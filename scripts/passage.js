import { booksList, chaptersList } from './data.js';

export const KJV = 'eng-kjv2006';
export const initial = { book: booksList.indexOf('John'), chapter: 1, translation: 'BSB' };

export function valid({ book, chapter, translation }) {
    return Number.isInteger(book) && Number.isInteger(chapter)
        && chapter >= 1 && chapter <= chaptersList[book]
        && [KJV, 'BSB'].includes(translation);
}

export function label({ book, chapter, translation }) {
    return booksList[book].replace(/^Psalms$/, 'Psalm') + ' ' + chapter
        + ' · ' + (translation === KJV ? 'KJV' : 'BSB');
}

function slug(name) {
    return name.trim().toLowerCase().replace(/[ _-]+/g, '-').replace(/^psalm$/, 'psalms');
}

export function fromLink(params) {
    const match = params.get('ref')?.match(/^(.+)-(\d+)$/);
    if (!match) return null;
    const book = booksList.findIndex(name => slug(name) === slug(match[1]));
    const version = params.get('translation')?.toLowerCase();
    const translation = ['kjv', KJV].includes(version) ? KJV : 'BSB';
    const passage = { book, chapter: Number(match[2]), translation };
    return valid(passage) ? passage : null;
}

export function linkFor({ book, chapter, translation }) {
    const url = new URL(location.pathname, location.origin);
    url.searchParams.set('ref', slug(booksList[book]) + '-' + chapter);
    url.searchParams.set('translation', translation === KJV ? 'KJV' : 'BSB');
    return url.href;
}

export function adjacent({ book, chapter, translation }, direction) {
    chapter += direction;
    if (chapter < 1) {
        book = (book + booksList.length - 1) % booksList.length;
        chapter = chaptersList[book];
    } else if (chapter > chaptersList[book]) {
        book = (book + 1) % booksList.length;
        chapter = 1;
    }
    return { book, chapter, translation };
}
