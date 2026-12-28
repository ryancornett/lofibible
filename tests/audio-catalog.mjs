// Run with Node 22.18+ from the repository root: node tests/audio-catalog.mjs
// Check exact filenames and nonempty files without downloading the MP3s.
import { readdir, stat } from 'node:fs/promises';
import { audio, booksList, chaptersList, hymns, lofi } from '../scripts/data.js';
import { KJV } from '../scripts/passage.js';

const audioRoot = 'https://github.com/ryancornett/Bible_Audio/raw/main/';

async function narrationFiles() {
    const response = await fetch('https://api.github.com/repos/ryancornett/Bible_Audio/git/trees/main?recursive=1', {
        signal: AbortSignal.timeout(30000)
    });
    if (!response.ok) throw new Error('Cannot read Bible_Audio inventory. GitHub HTTP ' + response.status);
    const { tree, truncated } = await response.json();
    if (truncated || !Array.isArray(tree)) throw new Error('Incomplete Bible_Audio inventory');
    return new Map(tree.filter(item => item.type === 'blob').map(item => [item.path, item.size]));
}

async function musicFiles() {
    const files = new Map();
    for (const folder of ['chill', 'hymns']) {
        const directory = './assets/audio/' + folder;
        for (const entry of await readdir(directory, { withFileTypes: true })) {
            if (!entry.isFile()) continue;
            const path = directory + '/' + entry.name;
            files.set(path, (await stat(path)).size);
        }
    }
    return files;
}

const [narration, music] = await Promise.all([narrationFiles(), musicFiles()]);
const seen = new Map();
let errors = 0;
function report(message) {
    errors++;
    console.error(message);
}

function check(label, path, files) {
    if (!path?.endsWith('.mp3') || !(files.get(path) > 0)) {
        report(label + ' — missing, empty, or malformed file: ' + (path ?? '(no path)'));
        return;
    }
    if (seen.has(path)) report(label + ' — duplicate of ' + seen.get(path) + ': ' + path);
    seen.set(path, label);
}

for (const [index, book] of booksList.entries()) {
    const chapters = audio[book];
    if (chapters?.length !== chaptersList[index]) report(book + ' — incorrect chapter count');
    for (let n = 1; n <= chaptersList[index]; n++) {
        for (const version of ['BSB', KJV]) {
            const name = version === KJV ? 'KJV' : 'BSB';
            const label = name + ' ' + book + ' ' + n;
            const url = chapters?.[n - 1]?.[version];
            const base = audioRoot + name + '/' + String(index + 1).padStart(2, '0') + '_';
            if (typeof url !== 'string' || !url.startsWith(base)) {
                report(label + ' — missing or unexpected URL: ' + url);
                continue;
            }
            check(label, url.slice(audioRoot.length), narration);
        }
    }
}

const tracks = [...lofi, ...hymns];
for (const track of tracks) {
    if (!track.title || !track.artist || !track.source) report('Incomplete credits: ' + track.file);
    check(track.title, track.file, music);
}
if (errors) {
    console.error(errors + ' audio catalog issue(s)');
    process.exitCode = 1;
} else {
    console.log('Verified ' + (seen.size - tracks.length) + ' narration files and ' + tracks.length + ' background tracks.');
}
