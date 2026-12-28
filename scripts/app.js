import { booksList, chaptersList, audio, apiRef, rates, cache, UpdateCache } from './data.js';
import { adjacent, fromLink, initial, KJV, label, linkFor, valid } from './passage.js';
import { read, save } from './preferences.js';
import { playMusic, pauseMusic } from './music.js';
import BuildChapter from './builder.js';
import Footer from './footer.js';
import { registerActions, setPassage, setPlaying, syncPosition } from './session.js';
import sleepTimer from './sleep.js';
import Theme from './theme.js';

const player = document.querySelector('#bible-player');
const playButtons = document.querySelectorAll('.play-pause');
const retry = document.querySelector('#retry');
const resume = document.querySelector('#continue');
const rate = document.querySelector('#playback-rate-selector');
const timer = document.querySelector('#timer');
const progress = document.querySelector('#seek');
const sleep = sleepTimer(pause);
const books = document.querySelector('#book-selector');
const chapters = document.querySelector('#chapter-selector');
const picker = document.querySelector('.translation-picker');
const reader = document.querySelector('#reader');
const heading = document.querySelector('#passage');
const text = document.querySelector('#chapter-text');
const copyStatus = document.querySelector('#copy-status');

let selection;
let wantsPlayback = false;
let attempt = 0;
let started = false;
let offset = 0;
const savedRate = read('rate');
let speed = Math.max(0, rates.findIndex(rate => Object.values(rate)[0] === savedRate));
let requestedText;

function format(seconds) {
    if (!Number.isFinite(seconds)) return '--:--';
    const minutes = Math.floor(seconds / 60);
    return String(minutes).padStart(2, '0') + ':' + String(Math.floor(seconds % 60)).padStart(2, '0');
}

function updateTimer() {
    const { duration, playbackRate } = player;
    const time = offset || player.currentTime;
    const elapsed = format(time / playbackRate);
    const total = format(duration / playbackRate);
    timer.textContent = elapsed + ' / ' + total;
    progress.disabled = !Number.isFinite(duration) || duration <= 0;
    progress.max = progress.disabled ? 1 : Math.ceil(duration);
    progress.value = progress.disabled ? 0 : Math.round(time);
    progress.style.setProperty('--played', progress.disabled ? '0%' : (100 * time / duration) + '%');
    progress.setAttribute('aria-valuetext', elapsed + ' of ' + total);
    syncPosition(player);
}

function seekTo(seconds) {
    if (!Number.isFinite(seconds) || !Number.isFinite(player.duration)) return;
    offset = 0;
    player.currentTime = Math.max(0, Math.min(seconds, player.duration));
    remember();
    updateTimer();
}

progress.addEventListener('input', () => seekTo(progress.valueAsNumber));
player.addEventListener('durationchange', updateTimer);
player.addEventListener('emptied', updateTimer);

function remember() {
    if (started && !player.ended && !offset && Number.isFinite(player.currentTime)) {
        save('position', { ...selection, time: player.currentTime });
    }
}

let lastSecond = -1;
player.addEventListener('timeupdate', () => {
    sleep.check();
    updateTimer();
    const second = Math.floor(player.currentTime);
    if (second !== lastSecond) {
        lastSecond = second;
        remember();
    }
});
window.addEventListener('pagehide', remember);
document.addEventListener('visibilitychange', () => {
    if (document.hidden) remember();
});

function seek() {
    if (player.readyState && offset) {
        player.currentTime = offset < player.duration ? offset : 0;
        offset = 0;
    }
    updateTimer();
}
player.addEventListener('loadedmetadata', seek);

function setSpeed() {
    const [name, value] = Object.entries(rates[speed])[0];
    rate.textContent = name;
    rate.ariaLabel = 'Change narration speed, currently ' + name;
    player.defaultPlaybackRate = player.playbackRate = value;
    updateTimer();
}
rate.addEventListener('click', () => {
    speed = (speed + 1) % rates.length;
    setSpeed();
    save('rate', player.defaultPlaybackRate);
});

function showPlaying(playing) {
    setPlaying(playing);
    for (const button of playButtons) {
        button.ariaLabel = playing ? 'Pause' : 'Play';
        button.querySelector('img').src = 'assets/icons/' + (playing ? 'pause' : 'play') + '.webp';
    }
}

function pause() {
    attempt++;
    wantsPlayback = false;
    remember();
    player.pause();
    pauseMusic();
    showPlaying(false);
}

function failed() {
    pause();
    retry.hidden = false;
}

function play() {
    const id = ++attempt;
    wantsPlayback = true;
    if (!retry.hidden || player.error) {
        offset ||= player.currentTime;
        started = false;
        player.load();
        retry.hidden = true;
    }
    // Both play calls must run within the gesture, before any awaits.
    playMusic();
    showPlaying(true);
    player.play().then(() => {
        if (id !== attempt) return;
        started = true;
        resume.hidden = true;
        remember();
    }).catch(() => {
        // A pause or a newer source can interrupt a pending play promise.
        if (id === attempt) failed();
    });
}

player.addEventListener('error', () => {
    if (player.error) failed();
});
player.addEventListener('pause', () => {
    if (wantsPlayback && player.paused && !player.ended && !player.error) pause();
});
player.addEventListener('ended', () => {
    if (player.ended && wantsPlayback && !sleep.stopAtEnd()) select(adjacent(selection, 1));
});
retry.addEventListener('click', play);
playButtons.forEach(button => button.addEventListener('click', () => {
    if (wantsPlayback) pause();
    else play();
}));
document.querySelectorAll('.restart').forEach(button => button.addEventListener('click', () => {
    offset = 0;
    player.currentTime = 0;
    remember();
    updateTimer();
}));

const bsbAttribution = "The Holy Bible, Berean Standard Bible, BSB is produced in cooperation with Bible Hub, Discovery Bible, OpenBible.com, and the Berean Bible Translation Committee. This text of God's Word has been dedicated to the public domain.";

async function render(passage) {
    requestedText?.abort();
    const request = new AbortController();
    requestedText = request;
    const { book, chapter, translation } = passage;
    const code = apiRef[book];
    text.textContent = 'Loading Scripture…';
    try {
        let data = cache[code + chapter + translation];
        if (!data) {
            const response = await fetch(
                'https://bible.helloao.org/api/' + translation + '/' + code + '/' + chapter + '.json',
                { signal: request.signal }
            );
            if (!response.ok) throw new Error('Text unavailable');
            data = await response.json();
        }
        if (request !== requestedText) return;
        if (data.book.id !== code || data.chapter.number !== chapter ||
            !data.chapter.content.some(item => item.type === 'verse')) throw new Error('Invalid chapter');
        const fragment = BuildChapter(data);
        UpdateCache(translation, data);
        const credit = document.createElement('div');
        credit.className = 'attribution';
        credit.textContent = (translation === KJV ? 'King James Bible.' : bsbAttribution)
            + ' Courtesy of bible.helloao.org.';
        text.replaceChildren(fragment, credit);
    } catch {
        if (request !== requestedText) return;
        const button = document.createElement('button');
        button.textContent = 'Retry text';
        button.addEventListener('click', () => render(passage));
        text.replaceChildren('Scripture text unavailable. ', button);
    }
}

function select(passage, time = 0) {
    remember();
    attempt++;
    started = false;
    offset = time;
    selection = passage;
    const { book, chapter, translation } = passage;
    books.value = book;
    chapters.replaceChildren();
    for (let i = 1; i <= chaptersList[book]; i++) chapters.add(new Option(i, i));
    chapters.value = chapter;
    document.querySelector('#kjv').classList.toggle('selected', translation === KJV);
    document.querySelector('#bsb').classList.toggle('selected', translation !== KJV);
    picker.ariaLabel = translation === KJV ? 'KJV, switch to BSB' : 'BSB, switch to KJV';
    heading.textContent = label(passage);
    setPassage(heading.textContent);
    reader.scrollTop = 0;
    copyStatus.textContent = '';
    retry.hidden = true;
    progress.disabled = true;
    progress.value = 0;
    progress.style.setProperty('--played', '0%');
    timer.textContent = format(time / player.defaultPlaybackRate) + ' / --:--';
    player.src = audio[booksList[book]][chapter - 1][translation];
    if (wantsPlayback) play();
    render(passage);
}

booksList.forEach((name, index) => books.add(new Option(name, index)));
books.addEventListener('change', () => select({ ...selection, book: Number(books.value), chapter: 1 }));
chapters.addEventListener('change', () => select({ ...selection, chapter: Number(chapters.value) }));
picker.addEventListener('click', () => select({
    ...selection, translation: selection.translation === KJV ? 'BSB' : KJV
}));
document.querySelector('.next').addEventListener('click', () => select(adjacent(selection, 1)));
document.querySelector('.previous').addEventListener('click', () => select(adjacent(selection, -1)));

registerActions({
    play: () => { if (!wantsPlayback) play(); },
    pause,
    stop: pause,
    nexttrack: () => select(adjacent(selection, 1)),
    previoustrack: () => select(adjacent(selection, -1)),
    seekto: ({ seekTime }) => seekTo(seekTime),
    seekbackward: ({ seekOffset = 10 }) => seekTo(player.currentTime - seekOffset),
    seekforward: ({ seekOffset = 10 }) => seekTo(player.currentTime + seekOffset)
});

let copyTimeout;
function showCopied() {
    clearTimeout(copyTimeout);
    const chip = document.createElement('span');
    chip.textContent = 'Link copied';
    copyStatus.replaceChildren(chip);
    copyTimeout = setTimeout(() => chip.remove(), 3400);
}

document.querySelector('#copy-link').addEventListener('click', async () => {
    const passage = selection;
    const link = linkFor(passage);
    try {
        await navigator.clipboard.writeText(link);
        if (selection === passage) showCopied();
    } catch {
        window.prompt('Copy passage link', link);
    }
});

const linked = fromLink(new URLSearchParams(location.search));
const saved = read('position');
const returning = !linked && valid(saved) && Number.isFinite(saved.time) && saved.time >= 0;
const last = { book: saved.book, chapter: saved.chapter, translation: saved.translation };
setSpeed();
select(linked ?? (returning ? last : initial));
if (returning) {
    resume.textContent = 'Continue listening · ' + label(last) + ' at ' + format(saved.time);
    resume.hidden = false;
    resume.addEventListener('click', () => {
        if (wantsPlayback) pause();
        if (selection !== last) select(last);
        offset = saved.time;
        seek();
        play();
    });
}

Theme(reader);
Footer();
document.body.classList.remove('delayed');
document.body.classList.add('loaded');
document.querySelector('.background').classList.remove('flash', 'loader');
