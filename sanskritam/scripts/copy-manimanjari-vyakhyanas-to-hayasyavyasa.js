// Copies the मणिमञ्जरी-प्रकाशः and श्रीमच्छलारि गूडप्रकाशिका commentaries from
// साहित्यम् › मणिमञ्जरी (text_id 3) over to तत्त्वम् › हयास्यव्यासः › मणिमञ्जरी
// (text_id 321 — NOT the 322 "AI" reference copy), verse by verse, matched by
// (chapter_number, verse_number). Only adds a commentary where the target verse
// doesn't already have one of that type; never overwrites or duplicates.
//
// Run from sanskritam/web/public/data: node ../../scripts/copy-manimanjari-vyakhyanas-to-hayasyavyasa.js

const fs = require('fs');
const path = require('path');

const DATA_DIR = path.resolve(__dirname, '..', 'web', 'public', 'data');
const SRC_TEXT_ID = 3;
const DST_TEXT_ID = 321;

const PANES = [
    { key: 'sanskrit_vyakhyana', title: 'मणिमञ्जरी-प्रकाशः', match: ['संस्कृत व्याख्यान', 'मणिमञ्जरी-प्रकाशः'] },
    { key: 'gudaprakashika', title: 'श्रीमच्छलारि गूडप्रकाशिका', match: 'गूडप्रकाशिका' },
];

function matchesPaneType(commentaryType, match) {
    const type = commentaryType || '';
    const candidates = Array.isArray(match) ? match : [match];
    return candidates.some(m => type.indexOf(m) !== -1);
}

function readJson(relPath) {
    return JSON.parse(fs.readFileSync(path.join(DATA_DIR, relPath), 'utf8'));
}
function readJsonOrDefault(relPath, fallback) {
    try {
        return readJson(relPath);
    } catch (e) {
        if (e.code === 'ENOENT') return fallback;
        throw e;
    }
}
function writeJson(relPath, data) {
    fs.writeFileSync(path.join(DATA_DIR, relPath), JSON.stringify(data), 'utf8');
}

const meta = readJson('meta.json');
const srcChapters = meta.chapters.filter(c => c.text_id === SRC_TEXT_ID).sort((a, b) => a.chapter_number - b.chapter_number);
const dstChapters = meta.chapters.filter(c => c.text_id === DST_TEXT_ID).sort((a, b) => a.chapter_number - b.chapter_number);
const dstByChapterNumber = new Map(dstChapters.map(c => [c.chapter_number, c]));

const stats = {};
for (const p of PANES) stats[p.key] = { copied: 0, alreadyPresent: 0, missingInSource: 0, noTargetVerse: 0, verses: { copied: [], missingInSource: [], noTargetVerse: [] } };

for (const srcChapter of srcChapters) {
    const dstChapter = dstByChapterNumber.get(srcChapter.chapter_number);
    if (!dstChapter) continue;

    const srcVerses = readJson(`verses/${srcChapter.id}.json`);
    const dstVerses = readJson(`verses/${dstChapter.id}.json`);
    const dstVerseByNumber = new Map(dstVerses.map(v => [v.verse_number, v]));

    for (const srcVerse of srcVerses) {
        const dstVerse = dstVerseByNumber.get(srcVerse.verse_number);
        const srcComm = readJsonOrDefault(`commentary/${srcVerse.id}.json`, { commentaries: [] });
        const srcCommentaries = srcComm.commentaries || [];

        for (const p of PANES) {
            const match = srcCommentaries.find(c => matchesPaneType(c.commentary_type, p.match));
            const label = `${srcVerse.verse_number} (text 3 verse ${srcVerse.id})`;

            if (!dstVerse) {
                if (match) { stats[p.key].noTargetVerse++; stats[p.key].verses.noTargetVerse.push(label); }
                continue;
            }
            if (!match || !(match.content || '').trim()) {
                stats[p.key].missingInSource++;
                stats[p.key].verses.missingInSource.push(label);
                continue;
            }

            const dstCommPath = `commentary/${dstVerse.id}.json`;
            const dstComm = readJsonOrDefault(dstCommPath, { verse: dstVerse, commentaries: [] });
            dstComm.commentaries = dstComm.commentaries || [];
            const already = dstComm.commentaries.find(c => matchesPaneType(c.commentary_type, p.match));
            if (already) {
                stats[p.key].alreadyPresent++;
                continue;
            }

            const nextId = dstComm.commentaries.reduce((m, c) => Math.max(m, c.id || 0), 0) + 1;
            dstComm.commentaries.push({
                id: nextId,
                verse_id: dstVerse.id,
                commentary_type: match.commentary_type,
                author: match.author || '',
                lang: match.lang,
                content: match.content,
            });
            writeJson(dstCommPath, dstComm);
            stats[p.key].copied++;
            stats[p.key].verses.copied.push(`${dstChapter.chapter_number}.${dstVerse.verse_number} (text 321 verse ${dstVerse.id})`);
        }
    }
}

console.log(JSON.stringify(stats, null, 2));
