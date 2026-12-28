import { lofi, hymns } from './data.js';
import { read, save } from './preferences.js';

const player = new Audio();
const slider = document.querySelector('#lofi-volume');
const mute = document.querySelector('#mute');
const picker = document.querySelector('.playlist-selector');
const title = document.querySelector('#song-title');
const artist = document.querySelector('#song-artist');
const link = document.querySelector('.artist-link');
const lists = { all: [...lofi, ...hymns], hymns, chill: lofi };
const saved = read('mix');
let list = Object.keys(lists).includes(saved.list) ? saved.list : 'all';
let muted = saved.muted === true;
if (Number.isFinite(saved.volume)) slider.value = saved.volume;

let context, gain, track, lastFile;
let attempt = 0;
let musicRequested = false;
player.preload = 'none';

function updateMix() {
    const volume = slider.valueAsNumber;
    const level = muted ? 0 : volume;
    if (gain) gain.gain.value = level;
    else player.volume = level;
    const icon = !level ? 'muted' : level <= 0.2 ? 'quiet' : level <= 0.4 ? 'medium' : 'loud';
    mute.querySelector('img').src = 'assets/icons/' + icon + '.webp';
    mute.ariaLabel = (level ? 'Mute' : 'Unmute') + ' background music';
    picker.ariaLabel = 'Change playlist, currently ' + (list === 'all' ? 'hymns and chill' : list);
    for (const id of ['all-tracks', 'chill-playlist', 'hymns-playlist']) {
        document.getElementById(id).classList.toggle('selected', list === 'all' || id.startsWith(list));
    }
    save('mix', { volume, muted, list });
}

slider.addEventListener('input', () => {
    muted = false;
    updateMix();
});
mute.addEventListener('click', () => {
    if (!slider.valueAsNumber) {
        slider.value = 0.26;
        muted = false;
    } else muted = !muted;
    updateMix();
});
updateMix();

function connect() {
    const AudioContext = window.AudioContext || window.webkitAudioContext;
    if (!AudioContext || context) return;
    context = new AudioContext();
    gain = context.createGain();
    const compressor = context.createDynamicsCompressor();
    compressor.threshold.value = -30;
    compressor.ratio.value = 3;
    compressor.attack.value = compressor.release.value = 0.35;
    context.createMediaElementSource(player).connect(gain).connect(compressor).connect(context.destination);
    player.volume = 1;
    updateMix();
}

function chooseTrack() {
    const choices = lists[list].filter(item => item.file !== lastFile);
    track = choices[Math.floor(Math.random() * choices.length)] ?? lists[list][0];
    lastFile = track.file;
    player.src = track.file;
    title.textContent = track.title;
    artist.textContent = track.artist;
    link.href = track.source;
}

function unavailable() {
    // Keep the listening intent so Next can recover without restarting narration.
    attempt++;
    player.pause();
    track = null;
    title.textContent = 'Background music unavailable';
    artist.textContent = '';
    link.removeAttribute('href');
}

export function playMusic() {
    musicRequested = true;
    const id = ++attempt;
    try {
        connect();
        if (!track || player.error || player.ended) chooseTrack();
        const resume = context && context.state !== 'running' ? context.resume() : undefined;
        Promise.all([resume, player.play()]).catch(() => {
            if (attempt === id) unavailable();
        });
    } catch {
        unavailable();
    }
}

export function pauseMusic() {
    musicRequested = false;
    attempt++;
    player.pause();
}

player.addEventListener('error', () => {
    if (player.error) unavailable();
});
player.addEventListener('ended', () => {
    if (musicRequested && player.ended) playMusic();
});
function nextTrack() {
    chooseTrack();
    if (musicRequested) playMusic();
}

document.querySelector('#next-track').addEventListener('click', nextTrack);
picker.addEventListener('click', () => {
    list = { all: 'hymns', hymns: 'chill', chill: 'all' }[list];
    updateMix();
    nextTrack();
});
