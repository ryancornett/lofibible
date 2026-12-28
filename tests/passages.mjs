// Run with Node 22.18+ using node tests/passages.mjs
import assert from 'node:assert/strict';
import { booksList, chaptersList, audio } from '../scripts/data.js';
import { KJV, adjacent, linkFor, fromLink } from '../scripts/passage.js';

globalThis.location = new URL('https://lofi.bible/');
for (const translation of ['BSB', KJV]) {
    const sources = new Set();
    for (const [book, name] of booksList.entries()) {
        for (let chapter = 1; chapter <= chaptersList[book]; chapter++) {
            const passage = { book, chapter, translation };
            const link = new URL(linkFor(passage));
            assert.deepEqual(fromLink(link.searchParams), passage);
            assert.deepEqual(adjacent(adjacent(passage, 1), -1), passage);
            const source = audio[name][chapter - 1][translation];
            assert.ok(source && !sources.has(source), source);
            sources.add(source);
        }
    }
    assert.equal(sources.size, 1189);
    console.log(translation, sources.size, 'chapter links and navigation checks passed');
}
for (const ref of ['genesis-0', 'john-22', 'unknown-4', '1-john', 'genesis-3.5']) {
    assert.equal(fromLink(new URLSearchParams({ ref })), null);
}
