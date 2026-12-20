#!/usr/bin/env node
// Mahabharata Tatparya Nirnaya (हयास्यव्यासः folder under तत्त्वम्) — setup + per-shloka
// commentary generation through OpenRouter.
//
//   node scripts/mbtn-hayasyavyasa.js setup
//       Creates the category / text / chapter in meta.json and writes the verses of
//       adhyaya 1 (parsed from web/public/महाभारततात्पर्यनिर्णयः). Idempotent.
//
//   OPENROUTER_API_KEY=sk-or-... node scripts/mbtn-hayasyavyasa.js generate --verses 1,2
//       Generates commentary for the listed shlokas, ONE shloka (one API call) at a time.
//       --verses 1,2,5-9 | --all        which shlokas
//       --force                         regenerate shlokas that already have commentary
//       --model <slug>                  default google/gemini-4-neon (or OPENROUTER_MODEL).
//                                       A ":batch" slug uses OpenRouter's async Batches API instead (one
//                                       request per shloka, polled until done — can take hours);
//                                       --sync forces the plain chat endpoint.
//
//   OPENROUTER_API_KEY=... node scripts/mbtn-hayasyavyasa.js collect --batch <id>
//       Resume waiting for / saving a previously submitted batch.
//
// Requires Node >= 18 (global fetch). The API key is read from the environment only and is
// never written to disk.
//
// The system prompt, user prompt and JSON schema are taken verbatim from web/public/mbtn.md.
// Output per shloka:
//   verses/{chapter}.json            → verse row gets avatarnika / padaccheda / anvaya
//   commentary/{verse_id}.json       → { verse, commentaries: [प्रतिपदार्थः कोशश्च, व्याख्यानम्, तात्पर्यम्,
//                                        प्रमाणानि, व्याकरणम्, अलङ्कारः, छन्दः, कन्नड भावार्थः] }
'use strict';

const fs = require('fs');
const path = require('path');
const os = require('os');

const ROOT = path.join(__dirname, '..');
const DATA = path.join(ROOT, 'web/public/data');
const DEFAULT_SOURCE = path.join(ROOT, 'web/public/महाभारततात्पर्यनिर्णयः');

const TATTVAM_CATEGORY_ID = 13;
const CATEGORY_NAME = 'हयास्यव्यासः';
const TEXT_NAME = 'महाभारततात्पर्यनिर्णयः';
const DEFAULT_MODEL = 'google/gemini-4-neon';
const SOURCE_TEXT = 'महाभारततात्पर्यनिर्णयः';

const ADHYAYA_CONFIG = {
    1: { chapterName: 'प्रथमोऽध्यायः', english: 'Adhyaya 1', verseIdBase: 730000000, source: path.join(ROOT, 'web/public/महाभारततात्पर्यनिर्णयः') },
    2: { chapterName: 'द्वितीयोऽध्यायः', english: 'Adhyaya 2', verseIdBase: 730002000, source: path.join(ROOT, 'web/public/mbtn-adhyaya2.txt') },
    3: { chapterName: 'तृतीयोऽध्यायः', english: 'Adhyaya 3', verseIdBase: 730003000, source: path.join(ROOT, 'web/public/mbtn-adhyaya3.txt') },
    4: { chapterName: 'चतुर्थोऽध्यायः', english: 'Adhyaya 4', verseIdBase: 730004000, source: path.join(ROOT, 'web/public/mbtn-adhyaya4.txt') },
    5: { chapterName: 'पञ्चमोऽध्यायः', english: 'Adhyaya 5', verseIdBase: 730005000, source: path.join(ROOT, 'web/public/mbtn-adhyaya5.txt') },
    6: { chapterName: 'षष्ठोऽध्यायः', english: 'Adhyaya 6', verseIdBase: 730006000, source: path.join(ROOT, 'web/public/mbtn-adhyaya6.txt') },
    7: { chapterName: 'सप्तमोऽध्यायः', english: 'Adhyaya 7', verseIdBase: 730007000, source: path.join(ROOT, 'web/public/mbtn-adhyaya7.txt') },
    8: { chapterName: 'अष्टमोऽध्यायः', english: 'Adhyaya 8', verseIdBase: 730008000, source: path.join(ROOT, 'web/public/mbtn-adhyaya8.txt') },
    9: { chapterName: 'नवमोऽध्यायः', english: 'Adhyaya 9', verseIdBase: 730009000, source: path.join(ROOT, 'web/public/mbtn-adhyaya9.txt') },
    10: { chapterName: 'दशमोऽध्यायः', english: 'Adhyaya 10', verseIdBase: 730010000, source: path.join(ROOT, 'web/public/mbtn-adhyaya10.txt') },
    11: { chapterName: 'एकादशोऽध्यायः', english: 'Adhyaya 11', verseIdBase: 730011000, source: path.join(ROOT, 'web/public/mbtn-adhyaya11.txt') },
    12: { chapterName: 'द्वादशोऽध्यायः', english: 'Adhyaya 12', verseIdBase: 730012000, source: path.join(ROOT, 'web/public/mbtn-adhyaya12.txt') },
    13: { chapterName: 'त्रयोदशोऽध्यायः', english: 'Adhyaya 13', verseIdBase: 730013000, source: path.join(ROOT, 'web/public/mbtn-adhyaya13.txt') },
    14: { chapterName: 'चतुर्दशोऽध्यायः', english: 'Adhyaya 14', verseIdBase: 730014000, source: path.join(ROOT, 'web/public/mbtn-adhyaya14.txt') },
    15: { chapterName: 'पञ्चदशोऽध्यायः', english: 'Adhyaya 15', verseIdBase: 730015000, source: path.join(ROOT, 'web/public/mbtn-adhyaya15.txt') },
    16: { chapterName: 'षोडशोऽध्यायः', english: 'Adhyaya 16', verseIdBase: 730016000, source: path.join(ROOT, 'web/public/mbtn-adhyaya16.txt') },
    17: { chapterName: 'सप्तदशोऽध्यायः', english: 'Adhyaya 17', verseIdBase: 730017000, source: path.join(ROOT, 'web/public/mbtn-adhyaya17.txt') },
    18: { chapterName: 'अष्टादशोऽध्यायः', english: 'Adhyaya 18', verseIdBase: 730018000, source: path.join(ROOT, 'web/public/mbtn-adhyaya18.txt') },
    19: { chapterName: 'एकोनविंशोऽध्यायः', english: 'Adhyaya 19', verseIdBase: 730019000, source: path.join(ROOT, 'web/public/mbtn-adhyaya19.txt') },
    20: { chapterName: 'विंशोऽध्यायः', english: 'Adhyaya 20', verseIdBase: 730020000, source: path.join(ROOT, 'web/public/mbtn-adhyaya20.txt') },
    21: { chapterName: 'एकविंशोऽध्यायः', english: 'Adhyaya 21', verseIdBase: 730021000, source: path.join(ROOT, 'web/public/mbtn-adhyaya21.txt') },
    22: { chapterName: 'द्वाविंशोऽध्यायः', english: 'Adhyaya 22', verseIdBase: 730022000, source: path.join(ROOT, 'web/public/mbtn-adhyaya22.txt') },
    23: { chapterName: 'त्रयोविंशोऽध्यायः', english: 'Adhyaya 23', verseIdBase: 730023000, source: path.join(ROOT, 'web/public/mbtn-adhyaya23.txt') },
    24: { chapterName: 'चतुर्विंशोऽध्यायः', english: 'Adhyaya 24', verseIdBase: 730024000, source: path.join(ROOT, 'web/public/mbtn-adhyaya24.txt') },
    25: { chapterName: 'पञ्चविंशोऽध्यायः', english: 'Adhyaya 25', verseIdBase: 730025000, source: path.join(ROOT, 'web/public/mbtn-adhyaya25.txt') },
    26: { chapterName: 'षड्विंशोऽध्यायः', english: 'Adhyaya 26', verseIdBase: 730026000, source: path.join(ROOT, 'web/public/mbtn-adhyaya26.txt') },
    27: { chapterName: 'सप्तविंशोऽध्यायः', english: 'Adhyaya 27', verseIdBase: 730027000, source: path.join(ROOT, 'web/public/mbtn-adhyaya27.txt') },
    28: { chapterName: 'अष्टाविंशोऽध्यायः', english: 'Adhyaya 28', verseIdBase: 730028000, source: path.join(ROOT, 'web/public/mbtn-adhyaya28.txt') },
    29: { chapterName: 'एकोनत्रिंशोऽध्यायः', english: 'Adhyaya 29', verseIdBase: 730029000, source: path.join(ROOT, 'web/public/mbtn-adhyaya29.txt') },
    30: { chapterName: 'त्रिंशोऽध्यायः', english: 'Adhyaya 30', verseIdBase: 730030000, source: path.join(ROOT, 'web/public/mbtn-adhyaya30.txt') },
    31: { chapterName: 'एकत्रिंशोऽध्यायः', english: 'Adhyaya 31', verseIdBase: 730031000, source: path.join(ROOT, 'web/public/mbtn-adhyaya31.txt') },
    32: { chapterName: 'द्वात्रिंशोऽध्यायः', english: 'Adhyaya 32', verseIdBase: 730032000, source: path.join(ROOT, 'web/public/mbtn-adhyaya32.txt') },
};

function getAdhyayaCfg(args) {
    const num = +(args.adhyaya || 1);
    const cfg = ADHYAYA_CONFIG[num];
    if (!cfg) throw new Error(`Unsupported --adhyaya ${num}`);
    return { num, ...cfg };
}

// ── tiny helpers ──────────────────────────────────────────────────────────────
const readJson = (p) => JSON.parse(fs.readFileSync(p, 'utf8'));
const writeJson = (p, d, indent) => fs.writeFileSync(p, JSON.stringify(d, null, indent), 'utf8');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function parseArgs(argv) {
    const args = { _: [] };
    for (let i = 0; i < argv.length; i++) {
        const a = argv[i];
        if (a.startsWith('--')) {
            const key = a.slice(2);
            const next = argv[i + 1];
            if (next !== undefined && !next.startsWith('--')) { args[key] = next; i++; } else args[key] = true;
        } else args._.push(a);
    }
    return args;
}

// ── source parsing ────────────────────────────────────────────────────────────
const DEVA_DIGITS = '०१२३४५६७८९';
const devaToInt = (s) => parseInt([...s].map((c) => DEVA_DIGITS.indexOf(c)).join(''), 10);

function cleanVerseText(raw) {
    return raw
        .split('\n')
        .map((l) => l.trim())
        .filter(Boolean)
        .map((l) => l.replace(/[ \t]+([।॥])/g, '$1')) // project convention: no space before । ॥
        .join('\n');
}

/** Split the adhyaya file into [{ number, text }] using the "॥ N॥" verse-end markers. */
function parseSource(file) {
    const lines = fs.readFileSync(file, 'utf8').split('\n');
    // Skip the title + adhyaya heading lines; verses start at the first non-heading line.
    let start = 0;
    while (start < lines.length && (lines[start].trim() === '' || !/[।॥]/.test(lines[start]))) start++;
    const body = lines.slice(start).join('\n');

    const re = /॥\s*([०-९]+)\s*॥/g;
    const verses = [];
    let last = 0;
    let m;
    while ((m = re.exec(body))) {
        const text = body.slice(last, m.index).replace(/^\s*\\+\s*/, '');
        verses.push({ number: devaToInt(m[1]), text: cleanVerseText(text) });
        last = re.lastIndex;
    }
    const tail = body.slice(last).replace(/[\s\\]+/g, '');
    if (tail) throw new Error(`Unparsed trailing text after last verse: "${tail.slice(0, 40)}"`);
    verses.forEach((v, i) => {
        if (!v.text) throw new Error(`Verse ${i + 1} is empty`);
        if (v.number !== i + 1) {
            console.warn(`note: verse ${i + 1} had source marker ॥${v.number}॥ (normalized to ${i + 1})`);
            v.number = i + 1;
        }
    });
    return verses;
}

// ── setup: meta.json + verses file ────────────────────────────────────────────
function locate(meta, chapterName) {
    const category = meta.categories.find((c) => c.parent_id === TATTVAM_CATEGORY_ID && c.name_sanskrit === CATEGORY_NAME);
    const text = category && meta.texts.find((t) => t.category_id === category.id && t.name_sanskrit === TEXT_NAME);
    const chapter = text && meta.chapters.find((c) => c.text_id === text.id && c.name_sanskrit === chapterName);
    return { category, text, chapter };
}

function setup(args) {
    const cfg = getAdhyayaCfg(args);
    const metaPath = path.join(DATA, 'meta.json');
    const meta = readJson(metaPath);
    let { category, text, chapter } = locate(meta, cfg.chapterName);
    const maxId = (arr) => arr.reduce((m, x) => Math.max(m, x.id), 0);

    if (!category) {
        const siblings = meta.categories.filter((c) => c.parent_id === TATTVAM_CATEGORY_ID);
        category = {
            id: maxId(meta.categories) + 1,
            name_sanskrit: CATEGORY_NAME,
            name_english: 'Hayasyavyasa',
            description: '',
            icon: '📜',
            display_order: siblings.reduce((m, c) => Math.max(m, c.display_order || 0), 0) + 1,
            parent_id: TATTVAM_CATEGORY_ID,
        };
        meta.categories.push(category);
        console.log(`+ category ${category.id} ${CATEGORY_NAME}`);
    }
    if (!text) {
        text = {
            id: maxId(meta.texts) + 1,
            category_id: category.id,
            name_sanskrit: TEXT_NAME,
            name_english: 'Mahabharata Tatparya Nirnaya',
            description: '',
            author: 'श्रीमध्वाचार्यः',
            display_order: 1,
            has_audio: 0,
        };
        meta.texts.push(text);
        console.log(`+ text ${text.id} ${TEXT_NAME}`);
    }
    if (!chapter) {
        chapter = {
            id: maxId(meta.chapters) + 1,
            text_id: text.id,
            name_sanskrit: cfg.chapterName,
            name_english: cfg.english,
            chapter_number: cfg.num,
            display_order: cfg.num,
        };
        meta.chapters.push(chapter);
        console.log(`+ chapter ${chapter.id} ${cfg.chapterName}`);
    }
    writeJson(metaPath, meta);

    const versesPath = path.join(DATA, 'verses', `${chapter.id}.json`);
    const existing = fs.existsSync(versesPath) ? readJson(versesPath) : [];
    const byNum = new Map(existing.map((v) => [v.verse_number, v]));
    const parsed = parseSource(args.source || cfg.source);
    const rows = parsed.map((p) => {
        const old = byNum.get(String(p.number));
        return old
            ? { ...old, content_sanskrit: `${p.text}॥ ${devaDigits(p.number)}॥` } // refresh text, keep generated fields
            : {
                id: cfg.verseIdBase + p.number,
                chapter_id: chapter.id,
                verse_number: String(p.number),
                content_sanskrit: `${p.text}॥ ${devaDigits(p.number)}॥`,
                padaccheda: '',
                anvaya: '',
                meaning_sanskrit: '',
                meaning_english: '',
                audio_url: null,
                display_order: p.number,
                avatarnika: '',
            };
    });
    writeJson(versesPath, rows);
    console.log(`wrote ${rows.length} verses → ${path.relative(ROOT, versesPath)}`);
    console.log(`category ${category.id} · text ${text.id} · chapter ${chapter.id}`);
}

const devaDigits = (n) => String(n).replace(/\d/g, (d) => DEVA_DIGITS[d]);
// content_sanskrit without the trailing "॥ N॥" marker (what we send to the LLM)
const stripMarker = (s) => s.replace(/॥\s*[०-९]+\s*॥\s*$/, '').trim();

// ── LLM prompt + schema (verbatim from web/public/mbtn.md) ────────────────────
const str = { type: 'string' };
const obj = (properties) => ({ type: 'object', properties, required: Object.keys(properties), additionalProperties: false });
const arr = (items) => ({ type: 'array', items });

// JSON response schema — section 4 of mbtn.md (OpenRouter strict mode needs additionalProperties:false).
const SCHEMA = obj({
    metadata: obj({ source_text: str, chapter: str, shloka_number: str, original_shloka: str }),
    avataranika: str,
    padaccheda: str,
    anvaya: str,
    kosha: arr(obj({ word: str, meaning: str, kosha_pramana: str })),
    vyakhyanam: arr(obj({ topic: str, explanation: str })),
    tatparyam: arr(obj({ topic: str, explanation: str })),
    pramanas: arr(obj({ concept: str, quote: str, source: str })),
    vyakaranam: arr(obj({ word: str, grammatical_notes: str })),
    alankaras: arr(obj({ name: str, explanation: str })),
    chandas: obj({ meter_name: str, lakshana: str, gana_breakdown: str }),
    kannada_bhavartha: obj({ translation: str, vishesha_tatparya: str }),
});

// System instruction — section 2 of mbtn.md (keep the two in sync).
const SYSTEM_PROMPT = `You are an expert Sanskrit scholar, traditional Vedanta commentator (specifically well-versed in Sri Madhvacharya's Dvaita philosophy and Tattvavada), and Kannada translator.

Your task is to analyze a given Sanskrit shloka (along with its source text metadata) and generate a comprehensive, traditional commentary strictly adhering to the provided JSON schema.

Guidelines for each section:
1. Context (Avataranika): Explain the philosophical and textual context in lucid Sanskrit.
2. Padaccheda & Anvaya: Provide accurate word-splitting and prose order in Sanskrit.
3. Kosha (Pratipadartha & Kosha): Give a word-by-word table in the order of the shloka, one row per word, with every compound split into its component words (e.g. विश्वोदयस्थितिलय → विश्वम्, उदयः, स्थितिः, लयः). 'word' is the word in its basic dictionary (nominative / pratipadika) form, e.g. नारायणः, परिपूर्णः, गुणः, अर्णवः. 'meaning' is a short Sanskrit synonym or gloss. 'kosha_pramana' is the supporting lexicon quotation followed by its source in brackets, e.g. "विष्णुर्नारायणः कृष्णो वैकुण्ठो विष्टरश्रवाः" (अमरः). Quote only standard kosha verses (Amarakosha, Medini, Vishvaprakasha, Haimakosha, Vaijayanti, etc.) that you are certain of; use an empty string when there is no kosha quotation or you are not certain. Do not fabricate quotes.
4. Vyakhyanam: Give a detailed, traditional word-by-word and phrase-by-phrase explanation of the shloka in lucid Sanskrit (what each word or phrase signifies and how the sentence is construed, referencing traditional commentaries like Bhavaprakashika or Padarthadipika where applicable), as a list of topic/explanation entries.
5. Tatparyam: Separately from the vyakhyanam, state the overall philosophical purport of the shloka (the Dvaita / Tattvavada siddhanta it establishes) in Sanskrit, as a list of topic/explanation entries. Do not repeat the vyakhyanam.
6. Scriptural Proofs (Pramanas): Cite authentic Vedic, Upanishadic, Puranic, or Brahma Sutra quotes supporting the concepts in the shloka. Do not fabricate quotes.
7. Grammar (Vyakaranam): Provide Paninian grammatical derivations (Samasa, Sandhi, Vibhakti, Pratyaya, Sutra references) for key words.
8. Alankara: Identify and explain the Sanskrit figures of speech (Arthalankara/Shabdalankara).
9. Chandas: Identify the meter, provide its classical definition (Lakshana), and show the Gana/Matra breakdown (Laghu 'I' and Guru 'S') for the first quarter (Pada).
10. Kannada Bhavartha: Provide a clear, devotional, and philosophically accurate translation and special purport (Vishesha Tatparya) in Kannada.

Formatting Rules:
- Ensure all Sanskrit and Kannada text uses proper Unicode Devanagari and Kannada scripts respectively.
- Output clean plain text inside JSON string values without unnecessary markdown wrappers.`;

// User prompt — section 3 of mbtn.md with the placeholders filled in.
function buildUserPrompt(verse, chapterInfo) {
    return `Analyze the following shloka and generate the complete structured commentary:

Source Text: ${SOURCE_TEXT}
Chapter/Section: ${chapterInfo}
Shloka:
${stripMarker(verse.content_sanskrit)}`;
}

const API = 'https://openrouter.ai/api/v1';

function requestBody(system, user) {
    return {
        temperature: 0.2,
        max_tokens: 32000,
        messages: [{ role: 'system', content: system }, { role: 'user', content: user }],
        response_format: { type: 'json_schema', json_schema: { name: 'shloka_commentary', strict: true, schema: SCHEMA } },
    };
}

async function api(apiKey, method, url, payload) {
    const res = await fetch(API + url, {
        method,
        headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
        body: payload ? JSON.stringify(payload) : undefined,
        signal: AbortSignal.timeout(15 * 60 * 1000),
    });
    const text = await res.text();
    let body;
    try { body = JSON.parse(text); } catch (_) { throw new Error(`HTTP ${res.status}: non-JSON response: ${text.slice(0, 300)}`); }
    if (!res.ok) throw new Error(`HTTP ${res.status}: ${JSON.stringify(body.error || body).slice(0, 500)}`);
    return body;
}

/** Pull the assistant text out of a chat-completions style body. */
function completionText(body) {
    const choice = body && body.choices && body.choices[0];
    const content = choice && choice.message && choice.message.content;
    if (!content) throw new Error(`Empty completion (finish_reason=${choice && choice.finish_reason})`);
    return content;
}

async function callSync({ apiKey, model, system, user }) {
    const body = await api(apiKey, 'POST', '/chat/completions', { model, ...requestBody(system, user) });
    return { content: completionText(body), usage: body.usage };
}

// Batch mode: ONE request per shloka inside a batch (async, ~half price). Field order matters
// to the API: endpoint/model must precede requests.
async function submitBatch({ apiKey, model, items }) {
    return api(apiKey, 'POST', '/batches', {
        endpoint: '/v1/chat/completions',
        model,
        requests: items.map((it) => ({ custom_id: `shloka-${it.n}`, body: requestBody(SYSTEM_PROMPT, it.user) })),
    });
}

async function waitForBatch(apiKey, id) {
    const t0 = Date.now();
    for (;;) {
        let b;
        try {
            b = await api(apiKey, 'GET', `/batches/${id}`);
        } catch (e) {
            // A just-submitted batch can briefly 404; 429/5xx are transient too — keep polling.
            if (/HTTP (404|429|5\d\d)/.test(e.message) && Date.now() - t0 < 10 * 60 * 1000) {
                console.log(`  (transient: ${e.message.slice(0, 80)}) retrying…`);
                await sleep(15000);
                continue;
            }
            throw e;
        }
        const c = b.request_counts || {};
        console.log(`  batch ${id}: ${b.status} (${c.completed || 0} done, ${c.failed || 0} failed of ${c.total || '?'}) · ${Math.round((Date.now() - t0) / 1000)}s`);
        if (['completed', 'failed', 'expired', 'cancelled'].includes(b.status)) return b;
        await sleep(30000);
    }
}

function parseModelJson(content) {
    const t = content.trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '');
    return JSON.parse(t);
}

// ── LLM response → page records ───────────────────────────────────────────────
// Page layout (see MBTN_HAYASYA_PANES in VersePage.jsx):
//   verse row fields   : avatarnika (shown above the shloka), padaccheda, anvaya
//   commentary panes   : प्रतिपदार्थः कोशश्च (3-col table) · व्याख्यानम् (text) · तात्पर्यम् (text) ·
//                        प्रमाणानि (table) · व्याकरणम् (table) · अलङ्कारः (table) · छन्दः (text) · कन्नड भावार्थः (text)
// Tables are stored as { type:'samasa', headers, rows } — the page's generic HeaderedTable.
const clean = (s) => String(s || '').replace(/[ \t]*\n[ \t]*/g, ' ').replace(/[ \t]+([।॥])/g, '$1').trim();
const esc = (s) => String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const table = (headers, rows) => JSON.stringify({ type: 'samasa', headers, rows });

async function toRecords(d) {
    const commentaries = [];
    const add = (title, content) => { if (content && String(content).trim()) commentaries.push({ commentary_type: title, content }); };
    const rows = (list, cols) => list.map((r) => cols.map((c) => clean(r[c]) || '—')).filter((r) => r[0] !== '—');

    // प्रतिपदार्थः कोशश्च — पदम् | अर्थः | कोशः / प्रमाणम् (third cell may be empty)
    const kosha = d.kosha.map((r) => [clean(r.word), clean(r.meaning), clean(r.kosha_pramana)]).filter((r) => r[0]);
    if (kosha.length) add('प्रतिपदार्थः कोशश्च', table(['पदम्', 'अर्थः', 'कोशः / प्रमाणम्'], kosha));

    const topics = (list) => list
        .filter((v) => clean(v.explanation))
        .map((v) => `<b>${esc(clean(v.topic))}</b>\n${esc(clean(v.explanation))}`).join('\n\n');
    add('व्याख्यानम्', topics(d.vyakhyanam));
    add('तात्पर्यम्', topics(d.tatparyam));

    const pr = rows(d.pramanas, ['concept', 'quote', 'source']);
    if (pr.length) add('प्रमाणानि', table(['विषयः', 'प्रमाणवचनम्', 'स्रोतः'], pr));

    const vy = rows(d.vyakaranam, ['word', 'grammatical_notes']);
    if (vy.length) add('व्याकरणम्', table(['पदम्', 'व्याकरणविवरणम्'], vy));

    const al = rows(d.alankaras, ['name', 'explanation']);
    if (al.length) add('अलङ्कारः', table(['अलङ्कारः', 'विवरणम्'], al));

    const c = d.chandas;
    add('छन्दः', [`<b>${esc(clean(c.meter_name))}</b>`, `लक्षणम् — ${esc(clean(c.lakshana))}`, `गणविभागः (प्रथमपादः) — ${esc(clean(c.gana_breakdown))}`].join('\n'));

    const k = d.kannada_bhavartha;
    add('कन्नड भावार्थः', `${esc(clean(k.translation))}\n\n<b>ವಿಶೇಷ ತಾತ್ಪರ್ಯ</b>\n${esc(clean(k.vishesha_tatparya))}`);

    return { avatarnika: clean(d.avataranika), padaccheda: clean(d.padaccheda), anvaya: clean(d.anvaya), commentaries };
}

function validate(d) {
    for (const k of ['avataranika', 'padaccheda', 'anvaya']) if (typeof d[k] !== 'string' || !d[k].trim()) throw new Error(`field "${k}" missing/empty`);
    for (const k of ['kosha', 'vyakhyanam', 'tatparyam', 'pramanas', 'vyakaranam', 'alankaras']) if (!Array.isArray(d[k])) throw new Error(`field "${k}" is not an array`);
    if (!d.kosha.length) throw new Error('kosha is empty');
    if (!d.vyakhyanam.length) throw new Error('vyakhyanam is empty');
    if (!d.tatparyam.length) throw new Error('tatparyam is empty');
    if (!d.chandas || !d.kannada_bhavartha) throw new Error('chandas / kannada_bhavartha missing');
    if (!/[ಀ-೿]/.test(d.kannada_bhavartha.translation)) throw new Error('kannada translation contains no Kannada script');
    if (!/[ऀ-ॿ]/.test(d.avataranika)) throw new Error('avataranika contains no Devanagari');
}

// ── generate ──────────────────────────────────────────────────────────────────
function parseVerseSelection(sel, total) {
    const out = new Set();
    for (const part of String(sel).split(',')) {
        const m = part.trim().match(/^(\d+)(?:-(\d+))?$/);
        if (!m) throw new Error(`Bad --verses value "${part}"`);
        const a = +m[1]; const b = m[2] ? +m[2] : a;
        for (let i = a; i <= b; i++) { if (i < 1 || i > total) throw new Error(`Shloka ${i} out of range 1-${total}`); out.add(i); }
    }
    return [...out].sort((x, y) => x - y);
}

/** Convert a validated model response into records and write verses/ + commentary/ files. */
async function saveShloka(verses, versesPath, idx, data) {
    const verse = verses[idx];
    const rec = await toRecords(data);
    verses[idx] = { ...verse, padaccheda: rec.padaccheda, anvaya: rec.anvaya, avatarnika: rec.avatarnika };
    writeJson(versesPath, verses);
    writeJson(path.join(DATA, 'commentary', `${verse.id}.json`), {
        verse: verses[idx],
        commentaries: rec.commentaries.map((c, i) => ({ id: i + 1, verse_id: verse.id, commentary_type: c.commentary_type, author: null, content: c.content })),
    }, 2);
    console.log(`[${verse.verse_number}] saved → commentary/${verse.id}.json (${rec.commentaries.length} panes)`);
}

function loadChapter(args) {
    const cfg = getAdhyayaCfg(args || {});
    const { chapter } = locate(readJson(path.join(DATA, 'meta.json')), cfg.chapterName);
    if (!chapter) throw new Error('Run "setup" first.');
    const versesPath = path.join(DATA, 'verses', `${chapter.id}.json`);
    return { cfg, versesPath, verses: readJson(versesPath) };
}

function needKey() {
    const k = process.env.OPENROUTER_API_KEY;
    if (!k) throw new Error('Set OPENROUTER_API_KEY in the environment (it is never stored on disk).');
    return k;
}

/** Wait for a batch, then validate + save each shloka result. */
async function collect(args, key) {
    const apiKey = key || needKey();
    if (!args.batch) throw new Error('collect needs --batch <id>');
    const { versesPath, verses } = loadChapter(args);
    const b = await waitForBatch(apiKey, args.batch);
    if (b.status !== 'completed') throw new Error(`batch ended as ${b.status}: ${JSON.stringify(b.error)}`);
    let results = b.results;
    if (!results) results = (await api(apiKey, 'GET', `/batches/${args.batch}/results?limit=500`)).data || [];
    if (b.usage) console.log(`batch usage: ${b.usage.prompt_tokens}→${b.usage.completion_tokens} tokens · cost $${b.usage.cost}`);
    const num = (r) => parseInt(r.custom_id.slice('shloka-'.length), 10);
    let done = 0;
    for (const r of [...results].sort((x, y) => num(x) - num(y))) {
        const n = num(r);
        const idx = verses.findIndex((v) => +v.verse_number === n);
        try {
            if (r.error || !r.response) throw new Error(`request failed: ${JSON.stringify(r.error)}`);
            const data = parseModelJson(completionText(r.response.body));
            validate(data);
            await saveShloka(verses, versesPath, idx, data);
            done++;
        } catch (e) {
            console.log(`[${n}] FAILED: ${e.message}  (re-run with --force --verses ${n})`);
            process.exitCode = 1;
        }
    }
    console.log(`\ndone: ${done}/${results.length} saved`);
}

async function generate(args) {
    const apiKey = needKey();
    let model = args.model || process.env.OPENROUTER_MODEL || DEFAULT_MODEL;
    const batchMode = /:batch$/.test(model) && !args.sync;
    model = model.replace(/:batch$/, ''); // the Batches API takes the plain slug
    const { cfg, versesPath, verses } = loadChapter(args);
    const total = verses.length;
    const list = args.all ? verses.map((v) => +v.verse_number) : parseVerseSelection(args.verses || '', total);
    if (!list.length) throw new Error('Nothing selected: pass --verses 1,2 or --all');

    const items = [];
    for (const n of list) {
        const idx = verses.findIndex((v) => +v.verse_number === n);
        const verse = verses[idx];
        if (fs.existsSync(path.join(DATA, 'commentary', `${verse.id}.json`)) && !args.force) { console.log(`[${n}] already has commentary — skipped (use --force)`); continue; }
        items.push({ n, idx, user: buildUserPrompt(verse, cfg.chapterName) });
    }
    if (!items.length) return console.log('nothing to do');
    console.log(`model: ${model}${batchMode ? ' (batch)' : ' (sync)'} · shlokas: ${items.map((i) => i.n).join(', ')}\n`);

    if (batchMode) {
        const b = await submitBatch({ apiKey, model, items });
        console.log(`submitted batch ${b.id} (${items.length} requests). To resume later: node scripts/mbtn-hayasyavyasa.js collect --batch ${b.id}`);
        return collect({ ...args, batch: b.id }, apiKey);
    }

    let done = 0;
    for (const it of items) {
        const n = it.n;
        let data;
        let lastErr;
        for (let attempt = 1; attempt <= 3 && !data; attempt++) {
            try {
                const t0 = Date.now();
                const r = await callSync({ apiKey, model, system: SYSTEM_PROMPT, user: it.user });
                const parsed = parseModelJson(r.content);
                validate(parsed);
                data = parsed;
                const u = r.usage || {};
                console.log(`[${n}] ok in ${((Date.now() - t0) / 1000).toFixed(1)}s · tokens ${u.prompt_tokens || '?'}→${u.completion_tokens || '?'}${u.cost !== undefined ? ` · cost $${u.cost}` : ''}`);
            } catch (e) {
                lastErr = e;
                console.log(`[${n}] attempt ${attempt} failed: ${e.message}`);
                if (attempt < 3) await sleep(2000 * attempt);
            }
        }
        if (!data) { console.log(`[${n}] GIVING UP: ${lastErr.message}`); process.exitCode = 1; continue; }
        await saveShloka(verses, versesPath, it.idx, data);
        done++;
    }
    console.log(`\ndone: ${done} generated`);
}

async function saveBatchCmd(args) {
    if (!args.batch) throw new Error('save needs --batch <json_file>');
    const { versesPath, verses } = loadChapter(args);
    const batchMap = readJson(args.batch);
    let saved = 0;
    for (const [numStr, data] of Object.entries(batchMap)) {
        const idx = verses.findIndex((v) => String(v.verse_number) === String(numStr));
        if (idx === -1) throw new Error(`Verse ${numStr} not found`);
        validate(data);
        await saveShloka(verses, versesPath, idx, data);
        saved++;
    }
    console.log(`saved ${saved} shloka(s).`);
}

// ── main ──────────────────────────────────────────────────────────────────────
(async () => {
    const args = parseArgs(process.argv.slice(2));
    const cmd = args._[0];
    if (cmd === 'setup') return setup(args);
    if (cmd === 'generate') return generate(args);
    if (cmd === 'collect') return collect(args);
    if (cmd === 'save') return saveBatchCmd(args);
    console.log('usage: node scripts/mbtn-hayasyavyasa.js setup|generate|collect|save [--adhyaya 1|2] ...');
})().catch((e) => { console.error(`error: ${e.message}`); process.exit(1); });
