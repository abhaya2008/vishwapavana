#!/usr/bin/env node
// Shrimanmanimanjari (हयास्यव्यासः folder under तत्त्वम्, category 70) — setup + validation/saving
// of per-shloka commentary generated with Antigravity Gemini 4 Hydrogen.
//
//   node scripts/manimanjari-hayasyavyasa.js setup
//   node scripts/manimanjari-hayasyavyasa.js save <verse_id> <json_file>
//   node scripts/manimanjari-hayasyavyasa.js save --batch <batch_map_json_file>
'use strict';

const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const DATA = path.join(ROOT, 'web/public/data');
const DEFAULT_SOURCE = path.join(ROOT, 'web/public/manimanjari_hayasya_moola.txt');

const CATEGORY_ID = 70; // हयास्यव्यासः under तत्त्वम् (13)
const TEXT_ID = 321;
const TEXT_NAME = 'श्रीमन्मणिमञ्जरी';
const CHAPTER_ID_BASE = 26603; // sarga N -> chapter_id 26603 + N (26604..26611)
const VERSE_ID_BASE = 731000000; // sarga S, display_order K -> 731000000 + S*1000 + K

const SARGA_NAMES = [
    { num: 1, sanskrit: 'प्रथमः सर्गः', english: 'Sarga 1' },
    { num: 2, sanskrit: 'द्वितीयः सर्गः', english: 'Sarga 2' },
    { num: 3, sanskrit: 'तृतीयः सर्गः', english: 'Sarga 3' },
    { num: 4, sanskrit: 'चतुर्थः सर्गः', english: 'Sarga 4' },
    { num: 5, sanskrit: 'पञ्चमः सर्गः', english: 'Sarga 5' },
    { num: 6, sanskrit: 'षष्ठः सर्गः', english: 'Sarga 6' },
    { num: 7, sanskrit: 'सप्तमः सर्गः', english: 'Sarga 7' },
    { num: 8, sanskrit: 'अष्टमः सर्गः', english: 'Sarga 8' },
];

const DEVA_DIGITS = '०१२३४५६७८९';
const devaToInt = (s) => parseInt([...s].map((c) => DEVA_DIGITS.indexOf(c)).join(''), 10);
const devaDigits = (n) => String(n).replace(/\d/g, (d) => DEVA_DIGITS[d]);

const readJson = (p) => JSON.parse(fs.readFileSync(p, 'utf8'));
const writeJson = (p, d, indent) => fs.writeFileSync(p, JSON.stringify(d, null, indent), 'utf8');

function cleanVerseText(raw) {
    return raw
        .split('\n')
        .map((l) => l.trim())
        .filter(Boolean)
        .map((l) => l.replace(/[ \t]+([।॥])/g, '$1'))
        .join('\n');
}

function parseSource(file) {
    const raw = fs.readFileSync(file, 'utf8');
    const lines = raw.split('\n');
    const sargaMap = new Map(SARGA_NAMES.map((s) => [s.sanskrit, s.num]));

    const sections = [];
    let current = null;
    for (const line of lines) {
        const t = line.trim();
        if (sargaMap.has(t)) {
            if (current) sections.push(current);
            current = { sarga: sargaMap.get(t), lines: [] };
        } else if (current) {
            current.lines.push(line);
        }
    }
    if (current) sections.push(current);
    if (sections.length !== 8) throw new Error(`Expected 8 sargas, found ${sections.length}`);

    const result = new Map();
    for (const sec of sections) {
        const body = sec.lines.join('\n');
        const re = /॥\s*([०-९]+)\s*॥/g;
        const verses = [];
        let last = 0;
        let m;
        while ((m = re.exec(body))) {
            const text = cleanVerseText(body.slice(last, m.index));
            const num = devaToInt(m[1]);
            if (!text) throw new Error(`Empty verse at Sarga ${sec.sarga} verse ${num}`);
            verses.push({ number: num, text });
            last = re.lastIndex;
        }
        const tail = body.slice(last).trim();
        if (tail) throw new Error(`Unparsed trailing text in Sarga ${sec.sarga}: "${tail.slice(0, 40)}"`);
        result.set(sec.sarga, verses);
    }
    return result;
}

function setup(sourceFile) {
    const metaPath = path.join(DATA, 'meta.json');
    const meta = readJson(metaPath);

    const cat = meta.categories.find((c) => c.id === CATEGORY_ID);
    if (!cat) throw new Error(`Category ${CATEGORY_ID} not found in meta.json`);

    let text = meta.texts.find((t) => t.id === TEXT_ID);
    if (!text) {
        const siblings = meta.texts.filter((t) => t.category_id === CATEGORY_ID);
        text = {
            id: TEXT_ID,
            category_id: CATEGORY_ID,
            name_sanskrit: TEXT_NAME,
            name_english: 'Shrimanmanimanjari (Hayasyavyasa)',
            description: 'श्रीमन्नारायणपण्डिताचार्यविरचिता श्रीमन्मणिमञ्जरी (हयास्यव्याससम्प्रदायव्याख्या)',
            author: 'श्रीमन्नारायणपण्डिताचार्यः',
            display_order: siblings.reduce((m, t) => Math.max(m, t.display_order || 0), 0) + 1,
            has_audio: 0,
        };
        meta.texts.push(text);
        console.log(`+ text ${text.id} ${text.name_sanskrit}`);
    } else {
        text.name_sanskrit = TEXT_NAME;
        text.name_english = 'Shrimanmanimanjari (Hayasyavyasa)';
        text.description = 'श्रीमन्नारायणपण्डिताचार्यविरचिता श्रीमन्मणिमञ्जरी (हयास्यव्याससम्प्रदायव्याख्या)';
    }

    const parsed = parseSource(sourceFile || DEFAULT_SOURCE);
    let totalVerses = 0;

    for (const s of SARGA_NAMES) {
        const chapId = CHAPTER_ID_BASE + s.num;
        let chap = meta.chapters.find((c) => c.id === chapId);
        if (!chap) {
            chap = {
                id: chapId,
                text_id: TEXT_ID,
                name_sanskrit: s.sanskrit,
                name_english: s.english,
                chapter_number: s.num,
                display_order: s.num,
            };
            meta.chapters.push(chap);
            console.log(`+ chapter ${chap.id} ${chap.name_sanskrit}`);
        } else if (chap.text_id !== TEXT_ID) {
            throw new Error(`Chapter ID collision at ${chapId}: belongs to text_id ${chap.text_id}`);
        }

        const versesPath = path.join(DATA, 'verses', `${chapId}.json`);
        const existing = fs.existsSync(versesPath) ? readJson(versesPath) : [];
        const byId = new Map(existing.map((v) => [v.id, v]));

        const sargaVerses = parsed.get(s.num);
        const rows = sargaVerses.map((p, idx) => {
            const order = idx + 1;
            const id = VERSE_ID_BASE + s.num * 1000 + order;
            const old = byId.get(id);
            const content_sanskrit = `${p.text}॥ ${devaDigits(p.number)}॥`;
            return old
                ? { ...old, verse_number: `${s.num}.${p.number}`, content_sanskrit, display_order: order }
                : {
                    id,
                    chapter_id: chapId,
                    verse_number: `${s.num}.${p.number}`,
                    content_sanskrit,
                    padaccheda: '',
                    anvaya: '',
                    meaning_sanskrit: '',
                    meaning_english: '',
                    audio_url: null,
                    display_order: order,
                    avatarnika: '',
                };
        });
        writeJson(versesPath, rows);
        totalVerses += rows.length;
        console.log(`  sarga ${s.num} (${chapId}): ${rows.length} verses → ${path.relative(ROOT, versesPath)}`);
    }

    writeJson(metaPath, meta);
    console.log(`setup complete: text ${TEXT_ID}, 8 chapters (${CHAPTER_ID_BASE + 1}..${CHAPTER_ID_BASE + 8}), ${totalVerses} verses`);
}

// ── LLM response → page records ───────────────────────────────────────────────
const clean = (s) => String(s || '').replace(/[ \t]*\n[ \t]*/g, ' ').replace(/[ \t]+([।॥])/g, '$1').trim();
const cleanKeepNewlines = (s) => String(s || '').split('\n').map((l) => l.trimEnd()).join('\n').trim();
const esc = (s) => String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

function validate(d) {
    for (const k of ['avataranika', 'padaccheda', 'anvaya', 'tatparyam', 'kannada_tatparya']) {
        if (typeof d[k] !== 'string' || !d[k].trim()) throw new Error(`field "${k}" missing/empty`);
    }
    for (const k of ['anvayartha', 'shabda_dhatu_samasa', 'sandhi', 'kosha', 'pramanam', 'vistrita_vyakhyanam']) {
        if (!Array.isArray(d[k])) throw new Error(`field "${k}" is not an array`);
    }
    if (!d.anvayartha.length) throw new Error('anvayartha is empty');
    if (!d.shabda_dhatu_samasa.length) throw new Error('shabda_dhatu_samasa is empty');
    if (!d.vistrita_vyakhyanam.length) throw new Error('vistrita_vyakhyanam is empty');
    if (!d.alankara_chandas || !d.alankara_chandas.chandas || !d.alankara_chandas.chandas.meter_name) {
        throw new Error('alankara_chandas.chandas missing');
    }
    if (!/[ऀ-ॿ]/.test(d.avataranika)) throw new Error('avataranika contains no Devanagari');
    if (!/[ಀ-೿]/.test(d.kannada_tatparya)) throw new Error('kannada_tatparya contains no Kannada script');
    const hasKannada = d.anvayartha.some((r) => /[ಀ-೿]/.test(r.kannada_meaning || ''));
    if (!hasKannada) throw new Error('anvayartha contains no Kannada script');
}

function toRecords(d) {
    const commentaries = [];
    const add = (title, content) => {
        if (content && String(content).trim()) commentaries.push({ commentary_type: title, content });
    };

    // 1. अन्वयार्थः (WordMeaningsTable: पदम् | अर्थः (कन्नड) | अर्थः (संस्कृत))
    const anvRows = d.anvayartha
        .map((r) => [
            cleanKeepNewlines(r.word),
            esc(clean(r.kannada_meaning)) || '—',
            esc(clean(r.sanskrit_meaning)) || '—',
        ])
        .filter((r) => r[0]);
    if (anvRows.length) {
        add('अन्वयार्थः', JSON.stringify({ type: 'word_meanings', rows: anvRows }));
    }

    // 2. शब्द-धातु-समासाः (2-column HeaderedTable matching श्रीमन्मणिमञ्जरी-व्याख्या)
    const sdsRows = d.shabda_dhatu_samasa
        .map((r) => {
            const parts = [];
            if (clean(r.grammatical_description)) parts.push(esc(clean(r.grammatical_description)));
            if (clean(r.samasa_vigraha)) parts.push(`<b>${esc(clean(r.samasa_vigraha))}</b>`);
            if (cleanKeepNewlines(r.dhatu_forms)) {
                parts.push(esc(cleanKeepNewlines(r.dhatu_forms)).replace(/\n/g, '<br />'));
            }
            return [esc(clean(r.word)), parts.join('<br />')];
        })
        .filter((r) => r[0] && r[1]);
    if (sdsRows.length) {
        add('शब्द-धातु-समासाः', JSON.stringify({
            type: 'samasa',
            headers: ['पदम्', 'शब्द-धातु-समासविवरणम्'],
            rows: sdsRows,
        }));
    }

    // 3. सन्धिः (numbered list matching page 3 of श्रीमन्मणिमञ्जरी-व्याख्या)
    if (d.sandhi.length) {
        const sandhiText = d.sandhi
            .filter((s) => clean(s.split) && clean(s.sandhi_pada))
            .map((s, i) => `${i + 1}. ${esc(clean(s.split))} = <b>${esc(clean(s.sandhi_pada))}</b> (${esc(clean(s.sandhi_type))})`)
            .join('\n');
        add('सन्धिः', sandhiText);
    }

    // 4. कोशः (numbered list matching page 3 of श्रीमन्मणिमञ्जरी-व्याख्या)
    if (d.kosha.length) {
        const koshaText = d.kosha
            .filter((k) => clean(k.word) && clean(k.citation))
            .map((k, i) => `${i + 1}. <b>${esc(clean(k.word))} —</b> ${esc(clean(k.citation))}`)
            .join('\n');
        add('कोशः', koshaText);
    }

    // 5. प्रमाणम् (topic-grouped bulleted quotes matching pages 3-4)
    if (d.pramanam.length) {
        const pramText = d.pramanam
            .filter((g) => clean(g.topic) && Array.isArray(g.quotes) && g.quotes.length)
            .map((g) => {
                const lines = [`<b>${esc(clean(g.topic))} —</b>`];
                for (const q of g.quotes) {
                    if (!clean(q.quote)) continue;
                    const src = clean(q.source) ? ` (${esc(clean(q.source))})` : '';
                    lines.push(`• <b>${esc(clean(q.pramana_type))} —</b> ${esc(clean(q.quote))}${src}`);
                }
                return lines.join('\n');
            })
            .join('\n\n');
        add('प्रमाणम्', pramText);
    }

    // 6. अलङ्कारः छन्दश्च (matching page 4)
    const acParts = [];
    for (const al of (d.alankara_chandas.alankaras || [])) {
        if (!clean(al.name)) continue;
        let block = `<b>${esc(clean(al.name))} —</b> ${esc(clean(al.explanation))}`;
        if (clean(al.lakshana)) block += `\nलक्षणम् — ${esc(clean(al.lakshana))}`;
        acParts.push(block);
    }
    const ch = d.alankara_chandas.chandas;
    if (ch && clean(ch.meter_name)) {
        let cBlock = `<b>छन्दः —</b> ${esc(clean(ch.meter_name))}`;
        if (clean(ch.lakshana)) cBlock += `\nलक्षणम् — ${esc(clean(ch.lakshana))}`;
        if (clean(ch.gana_breakdown)) cBlock += `\nगणविभागः — ${esc(clean(ch.gana_breakdown))}`;
        acParts.push(cBlock);
    }
    add('अलङ्कारः छन्दश्च', acParts.join('\n\n'));

    // 7. विस्तृतं व्याख्यानम् (bulleted detailed explanation matching page 4)
    if (d.vistrita_vyakhyanam.length) {
        const vyText = d.vistrita_vyakhyanam
            .filter((v) => clean(v.term) && clean(v.explanation))
            .map((v) => `• <b>${esc(clean(v.term))} —</b> ${esc(clean(v.explanation))}`)
            .join('\n\n');
        add('विस्तृतं व्याख्यानम्', vyText);
    }

    // 8. तात्पर्यम् (summary paragraph matching page 4)
    add('तात्पर्यम्', esc(clean(d.tatparyam)));

    // 9. ತಾತ್ಪರ್ಯ (Kannada Tatparya matching page 5)
    add('ತಾತ್ಪರ್ಯ', esc(cleanKeepNewlines(d.kannada_tatparya)));

    return {
        avatarnika: clean(d.avataranika),
        padaccheda: clean(d.padaccheda),
        anvaya: clean(d.anvaya),
        commentaries,
    };
}

function saveVerseMap(verseMap) {
    // Group by chapter_id (73100S000 -> sarga S -> chapter 26603 + S)
    const byChap = new Map();
    for (const [idStr, data] of Object.entries(verseMap)) {
        const id = parseInt(idStr, 10);
        const sarga = Math.floor((id - VERSE_ID_BASE) / 1000);
        const chapId = CHAPTER_ID_BASE + sarga;
        if (!byChap.has(chapId)) byChap.set(chapId, []);
        byChap.get(chapId).push({ id, data });
    }

    let saved = 0;
    for (const [chapId, items] of byChap.entries()) {
        const versesPath = path.join(DATA, 'verses', `${chapId}.json`);
        const verses = readJson(versesPath);
        for (const { id, data } of items) {
            const idx = verses.findIndex((v) => v.id === id);
            if (idx === -1) throw new Error(`Verse ID ${id} not found in ${versesPath}`);
            validate(data);
            const rec = toRecords(data);
            verses[idx] = {
                ...verses[idx],
                padaccheda: rec.padaccheda,
                anvaya: rec.anvaya,
                avatarnika: rec.avatarnika,
            };
            const commPath = path.join(DATA, 'commentary', `${id}.json`);
            writeJson(commPath, {
                verse: verses[idx],
                commentaries: rec.commentaries.map((c, i) => ({
                    id: i + 1,
                    verse_id: id,
                    commentary_type: c.commentary_type,
                    author: null,
                    content: c.content,
                })),
            }, 2);
            saved++;
        }
        writeJson(versesPath, verses);
    }
    return saved;
}

// ── CLI ───────────────────────────────────────────────────────────────────────
const args = process.argv.slice(2);
const cmd = args[0];

if (cmd === 'setup') {
    setup(args[1]);
} else if (cmd === 'save') {
    if (args[1] === '--batch') {
        const batchMap = readJson(args[2]);
        const n = saveVerseMap(batchMap);
        console.log(`Saved ${n} shloka(s).`);
    } else {
        const id = args[1];
        const data = readJson(args[2]);
        const n = saveVerseMap({ [id]: data });
        console.log(`Saved ${n} shloka (${id}).`);
    }
} else {
    console.log('usage: node scripts/manimanjari-hayasyavyasa.js setup [source_file] | save <verse_id> <json_file> | save --batch <map_json>');
    process.exit(1);
}
