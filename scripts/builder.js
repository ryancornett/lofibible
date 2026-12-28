function element(tag, className, text = '') {
    const node = document.createElement(tag);
    node.className = className;
    node.textContent = text;
    return node;
}

function verseNode(item) {
    const verse = element('div', 'verse');
    const body = element('span', 'verse-part');
    verse.append(element('span', 'verse-number', item.number), body);
    let line = body;
    let afterNote = false;
    for (const part of item.content) {
        if (part?.noteId != null) {
            afterNote = true;
            continue;
        }
        if (part?.lineBreak || part?.type === 'line_break') {
            line.append(document.createElement('br'));
            afterNote = false;
            continue;
        }
        const value = typeof part === 'string' ? part : part?.text;
        if (!value) continue;
        if (Number.isInteger(part.poem)) {
            verse.classList.add('poetry');
            if (!afterNote || line === body || line.dataset.indent !== String(part.poem)) {
                line = element('span', 'poem-line indent-' + part.poem);
                line.dataset.indent = part.poem;
                body.append(line);
            }
        }
        const text = value.replace(/¶\s*/g, '').replaceAll('\\n', '\n');
        if (line.lastChild?.nodeType === Node.TEXT_NODE &&
            !/\s$/.test(line.lastChild.data) && !/^[\s.,;:!?]/.test(text)) line.append(' ');
        line.append(text);
        afterNote = false;
    }
    return verse;
}

export default function BuildChapter(data) {
    const fragment = document.createDocumentFragment();
    for (const item of data.chapter.content) {
        if (item.type === 'verse') {
            fragment.append(verseNode(item), ' ');
        } else if (item.type === 'line_break') {
            fragment.append(element('p', 'line-break'));
        } else if (item.type === 'heading' || item.type === 'hebrew_subtitle') {
            const text = item.content.map(part => typeof part === 'string' ? part : part.text).join(' ');
            fragment.append(item.type === 'heading'
                ? element('h3', 'verse-heading', text)
                : element('h4', 'hebrew-subtitle', text));
        }
    }
    return fragment;
}
