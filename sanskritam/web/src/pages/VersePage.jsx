import { useState, useEffect, useCallback, useRef, useMemo } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { useDatabase, IS_STATIC, resolveUllekhaLinks, resolveAshtadhyayiRefs } from '../db/database';
import { generateLakaraForms, generateKrutForms, LAKARA_ENUM, KRUT_ENUM, UPASARGA_LIST } from '../utils/dhatuEngine';
import { hyphenateDevanagariText, hyphenateDevanagariHtml, stripSoftHyphens, installSoftHyphenCopyFix } from '../utils/devanagariHyphenate';

// Reading-size control (A-/A+): scales the document root's font-size, since the
// whole stylesheet is built on rem units — restored to the default on unmount
// so the preference doesn't leak into other pages.
const FONT_PX_DEFAULT = 16;
const FONT_PX_MIN = 13;
const FONT_PX_MAX = 22;
const FONT_PX_STEP = 1;

// Applied everywhere commentary/verse HTML is rendered, so both the Mahabharata
// ullekha cross-references and ashtadhyayi-com's <<sutra>> [[a.p.n]] citations
// (and its other inline markup) resolve to real links/styling instead of raw text.
function resolveRichText(html) {
    return resolveAshtadhyayiRefs(resolveUllekhaLinks(html));
}
import Header from '../components/Header';
import Footer from '../components/Footer';
import { EDIT_PASSWORD, isAuthed, storeAuth } from '../utils/auth';

// ── Auth Modal ─────────────────────────────────────────────────────────────────
function AuthModal({ onSuccess, onClose }) {
    const [pwd, setPwd] = useState('');
    const [err, setErr] = useState('');
    const inputRef = useRef(null);

    useEffect(() => { setTimeout(() => inputRef.current?.focus(), 50); }, []);

    const submit = () => {
        if (pwd === EDIT_PASSWORD) {
            storeAuth();
            onClose();
            onSuccess();
        } else {
            setErr('Incorrect password');
            setPwd('');
        }
    };

    return (
        <div className="auth-overlay" onClick={e => { if (e.target === e.currentTarget) onClose(); }}>
            <div className="auth-modal">
                <div className="auth-modal-hdr">
                    <span className="auth-modal-title">🔐 Editor Access</span>
                    <button className="bulk-close" onClick={onClose}>✕</button>
                </div>
                <div className="auth-modal-body">
                    <p className="auth-hint">Enter the editor password to unlock edit mode.</p>
                    <input
                        ref={inputRef}
                        type="password"
                        className="auth-input"
                        value={pwd}
                        onChange={e => { setPwd(e.target.value); setErr(''); }}
                        onKeyDown={e => e.key === 'Enter' && submit()}
                        placeholder="Password"
                        autoComplete="current-password"
                    />
                    {err && <div className="auth-error">{err}</div>}
                    <div className="auth-actions">
                        <button className="mm-editor-save" onClick={submit}>Unlock</button>
                        <button className="mm-editor-cancel" onClick={onClose}>Cancel</button>
                    </div>
                </div>
            </div>
        </div>
    );
}


// Standard set of headings shown as collapsible panes for every Manimanjari shloka.
// `field` reads directly from the verse row; `match` finds a commentary whose
// commentary_type contains the substring. Panes with no data render a placeholder.
const MANIMANJARI_PANES = [
    // Shown above the shloka (see DISPLAY_PANES below), kept here so Bulk Import can resolve its `field`.
    { key: 'avatarnika', title: 'अवतरणिका', field: 'avatarnika' },
    { key: 'padaccheda', title: 'पदच्छेदः', field: 'padaccheda' },
    { key: 'anvaya', title: 'अन्वयः', field: 'anvaya' },
    { key: 'anvayartha', title: 'अन्वयार्थः', match: 'अन्वयार्थ' },
    { key: 'sanskrit_vyakhyana', title: 'मणिमञ्जरी-प्रकाशः', match: ['संस्कृत व्याख्यान', 'मणिमञ्जरी-प्रकाशः'] },
    // Renamed from श्रीमच्छलारि गूडप्रकाशिका — match keeps the old title too, so
    // existing data saved under it still resolves to this pane (see the note
    // on sanskrit_vyakhyana's match array above for why this is necessary).
    { key: 'gudaprakashika', title: 'गूडभावप्रकाशिका', match: ['गूडप्रकाशिका', 'गूडभावप्रकाशिका'] },
    { key: 'shabda', title: 'शब्दः', match: 'शब्द' },
    { key: 'samasa', title: 'समासः', match: 'समास' },
    { key: 'sandhi', title: 'सन्धिः', match: 'सन्धि' },
    { key: 'dhatu', title: 'धातुः', match: 'धातु' },
    { key: 'tatparya', title: 'तात्पर्यम्', match: 'तात्पर्य' },
    { key: 'tatparya_kannada', title: 'ತಾತ್ಪರ್ಯ', match: 'ತಾತ್ಪರ್ಯ' },
    { key: 'vishesha', title: 'विशेषांशः', match: 'विशेष' },
    { key: 'akanksha', title: 'आकांक्षा', match: 'आकांक्षा' },
];

// Panes rendered as collapsible sections below the shloka — excludes avatarnika,
// which is displayed above the shloka instead (see the sticky verse card JSX).
const DISPLAY_PANES = MANIMANJARI_PANES.filter(p => p.key !== 'avatarnika');

// Text id of तत्त्वम् › हयास्यव्यासः › महाभारततात्पर्यनिर्णयः (see scripts/mbtn-hayasyavyasa.js).
const MBTN_HAYASYA_TEXT_IDS = [320];
// Panes follow the JSON schema in public/mbtn.md (padaccheda/anvaya come from the verse row).
const MBTN_HAYASYA_PANES = [
    { key: 'padaccheda', title: 'पदच्छेदः', field: 'padaccheda' },
    { key: 'anvaya', title: 'अन्वयः', field: 'anvaya' },
    { key: 'kosha', title: 'प्रतिपदार्थः कोशश्च', match: 'प्रतिपदार्थः' },
    { key: 'vyakhyanam', title: 'व्याख्यानम्', match: 'व्याख्यानम्' },
    { key: 'tatparyam', title: 'तात्पर्यम्', match: 'तात्पर्यम्' },
    { key: 'pramanas', title: 'प्रमाणानि', match: 'प्रमाणानि' },
    { key: 'vyakaranam', title: 'व्याकरणम्', match: 'व्याकरणम्' },
    { key: 'alankaras', title: 'अलङ्कारः', match: 'अलङ्कारः' },
    { key: 'chandas', title: 'छन्दः', match: 'छन्दः' },
    { key: 'kannada_bhavartha', title: 'कन्नड भावार्थः', match: 'कन्नड भावार्थः' },
];

// Text id of तत्त्वम् › हयास्यव्यासः › मणिमञ्जरी (see scripts/manimanjari-hayasyavyasa.js).
const MANIMANJARI_HAYASYA_TEXT_IDS = [321, 322]; // 322 = the "AI" reference copy under हयास्यव्यासः › AI
// Panes follow the श्रीमन्मणिमञ्जरी-व्याख्या structure in public/manimanjari-hayasya.md.
const MANIMANJARI_HAYASYA_PANES = [
    { key: 'padaccheda', title: 'पदच्छेदः', field: 'padaccheda' },
    { key: 'anvaya', title: 'अन्वयः', field: 'anvaya' },
    { key: 'anvayartha', title: 'अन्वयार्थः', match: 'अन्वयार्थः' },
    { key: 'shabda_dhatu_samasa', title: 'शब्द-धातु-समासाः', match: 'शब्द-धातु-समासाः' },
    { key: 'sandhi', title: 'सन्धिः', match: 'सन्धिः' },
    { key: 'kosha', title: 'कोशः', match: 'कोशः' },
    { key: 'pramanam', title: 'प्रमाणम्', match: 'प्रमाणम्' },
    { key: 'alankara_chandas', title: 'अलङ्कारः छन्दश्च', match: 'अलङ्कारः छन्दश्च' },
    // Carried over from the साहित्यम् › मणिमञ्जरी copy of this same text (see MANIMANJARI_PANES).
    { key: 'sanskrit_vyakhyana', title: 'मणिमञ्जरी-प्रकाशः', match: ['संस्कृत व्याख्यान', 'मणिमञ्जरी-प्रकाशः'] },
    { key: 'gudaprakashika', title: 'गूडभावप्रकाशिका', match: ['गूडप्रकाशिका', 'गूडभावप्रकाशिका'] },
    { key: 'vistrita_vyakhyanam', title: 'विस्तृतं व्याख्यानम्', match: 'विस्तृतं व्याख्यानम्' },
    { key: 'tatparyam', title: 'तात्पर्यम्', match: 'तात्पर्यम्' },
    { key: 'kannada_tatparya', title: 'ತಾತ್ಪರ್ಯ', match: 'ತಾತ್ಪರ್ಯ' },
];

// ── Bulk-import section map ────────────────────────────────────────────────────
const BULK_SECTION_MAP = {
    AVATARNIKA:          { key: 'avatarnika',           title: 'अवतरणिका',                     tableType: null },
    PADACCHEDA:          { key: 'padaccheda',          title: 'पदच्छेदः',                     tableType: null },
    ANVAYA:              { key: 'anvaya',               title: 'अन्वयः',                        tableType: null },
    ANVAYARTHA:          { key: 'anvayartha',           title: 'अन्वयार्थः',                    tableType: 'word_meanings' },
    SANSKRIT_VYAKHYANA:  { key: 'sanskrit_vyakhyana',  title: 'मणिमञ्जरी-प्रकाशः',           tableType: null },
    GUDAPRAKASHIKA:      { key: 'gudaprakashika',       title: 'गूडभावप्रकाशिका',              tableType: null },
    SHABDA:              { key: 'shabda',               title: 'शब्दः',                         tableType: 'shabda_analysis' },
    SAMASA:              { key: 'samasa',               title: 'समासः',                         tableType: 'samasa' },
    SANDHI:              { key: 'sandhi',               title: 'सन्धिः',                        tableType: 'sandhi' },
    DHATU:               { key: 'dhatu',                title: 'धातुः',                         tableType: 'dhatu' },
    TATPARYA:            { key: 'tatparya',             title: 'तात्पर्यम्',                    tableType: null },
    TATPARYA_KANNADA:    { key: 'tatparya_kannada',     title: 'ತಾತ್ಪರ್ಯ',                     tableType: null },
    VISHESHA:            { key: 'vishesha',             title: 'विशेषांशः',                     tableType: null },
    AKANKSHA:            { key: 'akanksha',             title: 'आकांक्षा',                      tableType: null },
};

function parseBulkText(raw) {
    const errors = [];
    const sections = [];

    if (!raw || !raw.trim()) {
        errors.push('Input is empty.');
        return { sections, errors };
    }

    // Split input line-by-line; each "## SECTION_NAME" line starts a new section.
    const lines = raw.split('\n');
    const rawBlocks = [];
    let current = null;
    for (const line of lines) {
        const m = line.match(/^##\s+([A-Z_]+)\s*$/);
        if (m) {
            if (current) rawBlocks.push(current);
            current = { name: m[1], lines: [] };
        } else if (current) {
            current.lines.push(line);
        }
    }
    if (current) rawBlocks.push(current);

    if (rawBlocks.length === 0) {
        errors.push('No section headers found. Each section must start with ## SECTION_NAME on its own line (e.g. ## PADACCHEDA).');
        return { sections, errors };
    }

    for (const block of rawBlocks) {
        const content = block.lines.join('\n').trim();
        const def = BULK_SECTION_MAP[block.name];

        if (!def) {
            errors.push(`Unknown section "## ${block.name}". Allowed: ${Object.keys(BULK_SECTION_MAP).join(', ')}`);
            continue;
        }
        if (!content) continue; // silently skip empty sections

        let parsedData = null;
        let sectionError = null;

        if (def.tableType === 'word_meanings') {
            // 2-or-3-column pipe-separated table: पदम् | कन्नड-अर्थः | संस्कृत-अर्थः (3rd optional)
            const WM_HEADERS = ['पदम्', 'अर्थः (कन्नड)', 'अर्थः (संस्कृत)'];
            const rows = content.split('\n')
                .map(l => l.trim()).filter(Boolean)
                .map(l => l.replace(/^\|/, '').replace(/\|$/, '').trim())
                .filter(l => !/^[-|\s]+$/.test(l))
                .filter(Boolean)
                .map(l => l.split('|').map(c => c.trim()))
                .filter(r => !(r.length >= 2 && r.every((c, i) => c === (WM_HEADERS[i] || c))));
            // Normalise to 3 columns (pad missing 3rd with empty string)
            const normRows = rows.map(r => r.length === 2 ? [...r, ''] : r);
            const badIdx = normRows.findIndex(r => r.length < 2);
            if (badIdx !== -1) {
                sectionError = `## ${block.name} line ${badIdx + 1}: expected "word | meaning" (pipe-separated), got: "${rows[badIdx].join(' ')}"`;
            } else {
                parsedData = { type: 'word_meanings', rows: normRows };
            }
        } else if (def.tableType === 'shabda_analysis') {
            // Six-column Sanskrit grammar table: पदम् | अन्तः | लिङ्गम् | शब्दः | विभक्तिः | वचनम्
            // Also handles Markdown table format from Gemini (including the LLM header row)
            const SHABDA_HEADERS = ['पदम्', 'अन्तः', 'लिङ्गम्', 'शब्दः', 'विभक्तिः', 'वचनम्'];
            const rows = content.split('\n')
                .map(l => l.trim()).filter(Boolean)
                .map(l => l.replace(/^\|/, '').replace(/\|$/, '').trim())
                .filter(l => !/^[-|\s]+$/.test(l)) // skip |---|---|...| separator lines
                .filter(Boolean)
                .map(l => l.split('|').map(c => c.trim()).filter(c => c))
                .filter(r => !(r.length === SHABDA_HEADERS.length && r.every((c, i) => c === SHABDA_HEADERS[i]))); // skip header row
            const badIdx = rows.findIndex(r => r.length !== SHABDA_HEADERS.length);
            if (badIdx !== -1) {
                sectionError = `## SHABDA line ${badIdx + 1}: expected exactly ${SHABDA_HEADERS.length} columns (${SHABDA_HEADERS.join(' | ')}), got ${rows[badIdx].length}.`;
            } else {
                parsedData = { type: 'shabda_analysis', headers: SHABDA_HEADERS, rows };
            }
        } else if (def.tableType === 'samasa') {
            const SAMASA_HEADERS = ['समासपदम्', 'अवयवाः', 'समासप्रकारः'];
            const rows = content.split('\n')
                .map(l => l.trim()).filter(Boolean)
                .map(l => l.replace(/^\|/, '').replace(/\|$/, '').trim())
                .filter(l => !/^[-|\s]+$/.test(l))
                .filter(Boolean)
                .map(l => l.split('|').map(c => c.trim()).filter(c => c))
                .filter(r => !(r.length === SAMASA_HEADERS.length && r.every((c, i) => c === SAMASA_HEADERS[i])));
            const badIdx = rows.findIndex(r => r.length !== 3);
            if (badIdx !== -1) {
                sectionError = `## SAMASA line ${badIdx + 1}: expected exactly 3 columns (समासपदम् | अवयवाः | समासप्रकारः), got ${rows[badIdx].length}.`;
            } else {
                parsedData = { type: 'samasa', headers: SAMASA_HEADERS, rows };
            }
        } else if (def.tableType === 'sandhi') {
            const SANDHI_HEADERS = ['सन्धिपदम्', 'शब्दौ', 'सन्धिप्रकारः'];
            const rows = content.split('\n')
                .map(l => l.trim()).filter(Boolean)
                .map(l => l.replace(/^\|/, '').replace(/\|$/, '').trim())
                .filter(l => !/^[-|\s]+$/.test(l))
                .filter(Boolean)
                .map(l => l.split('|').map(c => c.trim()).filter(c => c))
                .filter(r => !(r.length === SANDHI_HEADERS.length && r.every((c, i) => c === SANDHI_HEADERS[i])));
            const badIdx = rows.findIndex(r => r.length !== 3);
            if (badIdx !== -1) {
                sectionError = `## SANDHI line ${badIdx + 1}: expected exactly 3 columns (सन्धिपदम् | शब्दौ | सन्धिप्रकारः), got ${rows[badIdx].length}.`;
            } else {
                parsedData = { type: 'sandhi', headers: SANDHI_HEADERS, rows };
            }
        } else if (def.tableType === 'dhatu') {
            // Supports multiple dhatus: each HEADER: starts a new group; LAKARA: rows follow.
            // NOTE: <text>            → रूपसिद्धि text shown above the featured lakara.
            // LAKARA: <name> *        → trailing "*" marks this lakara as the one shown by
            //                           default (all 10 remain viewable via the "view all" popup).
            const dlines = content.split('\n').map(l => l.trim()).filter(Boolean);
            const dhatus = [];
            let curDhatu = null;
            let curTable = null;
            for (const dl of dlines) {
                if (dl.startsWith('HEADER:')) {
                    if (curTable && curDhatu) { curDhatu.tables.push(curTable); curTable = null; }
                    if (curDhatu) dhatus.push(curDhatu);
                    curDhatu = { header: dl.slice(7).trim(), note: '', primaryLakara: 0, tables: [] };
                } else if (dl.startsWith('NOTE:')) {
                    if (!curDhatu) curDhatu = { header: '', note: '', primaryLakara: 0, tables: [] };
                    curDhatu.note = dl.slice(5).trim();
                } else if (dl.startsWith('LAKARA:')) {
                    if (!curDhatu) curDhatu = { header: '', note: '', primaryLakara: 0, tables: [] };
                    if (curTable) curDhatu.tables.push(curTable);
                    let lakaraName = dl.slice(7).trim();
                    if (lakaraName.endsWith('*')) {
                        curDhatu.primaryLakara = curDhatu.tables.length;
                        lakaraName = lakaraName.slice(0, -1).trim();
                    }
                    curTable = { lakara: lakaraName, rows: [] };
                } else if (curTable) {
                    curTable.rows.push(dl.split('|').map(c => c.trim()));
                }
            }
            if (curTable && curDhatu) curDhatu.tables.push(curTable);
            if (curDhatu) dhatus.push(curDhatu);
            const totalTables = dhatus.reduce((s, d) => s + d.tables.length, 0);
            if (totalTables === 0) {
                sectionError = '## DHATU: at least one "HEADER: ..." + "LAKARA: ..." block is required.';
            } else {
                parsedData = { type: 'dhatu', dhatus };
            }
        }

        if (sectionError) {
            errors.push(sectionError);
        } else {
            sections.push({ key: def.key, title: def.title, content, parsedData });
        }
    }

    return { sections, errors };
}

// ── Bulk Import Modal ──────────────────────────────────────────────────────────
function BulkImportModal({ verse, commentaries, onClose, onSaved }) {
    const { bulkSaveVerse } = useDatabase();
    const [text, setText] = useState('');
    const [parsed, setParsed] = useState(null);
    const [saving, setSaving] = useState(false);
    const [savedOk, setSavedOk] = useState(false);
    const [saveError, setSaveError] = useState('');

    const handleValidate = () => {
        setParsed(parseBulkText(text));
        setSavedOk(false);
        setSaveError('');
    };

    const handleSave = async () => {
        if (!parsed || parsed.errors.length > 0) return;
        setSaving(true);
        setSaveError('');
        try {
            const changes = [];
            for (const sec of parsed.sections) {
                const paneDef = MANIMANJARI_PANES.find(p => p.key === sec.key);
                if (!paneDef) continue;
                const content = sec.parsedData ? JSON.stringify(sec.parsedData) : sec.content;
                if (paneDef.field) {
                    changes.push({ kind: 'verseField', fieldName: paneDef.field, value: content });
                } else {
                    const existing = commentaries.find(c => matchesPaneType(c.commentary_type, paneDef.match));
                    if (existing) {
                        // Migrate legacy commentary_type values to the current title.
                        changes.push({ kind: 'updateCommentary', id: existing.id, content, commentary_type: paneDef.title });
                    } else {
                        changes.push({ kind: 'createCommentary', commentary_type: paneDef.title, content });
                    }
                }
            }
            await bulkSaveVerse(verse.id, changes);
            setSavedOk(true);
            onSaved(); // refresh parent data; modal stays open to show success
        } catch (e) {
            setSaveError(e.message || 'Save failed');
        } finally {
            setSaving(false);
        }
    };

    const hasErrors  = parsed && parsed.errors.length > 0;
    const hasSections = parsed && parsed.sections.length > 0;

    const previewSummary = (sec) => {
        if (!sec.parsedData) {
            const s = sec.content.slice(0, 120);
            return s + (sec.content.length > 120 ? '…' : '');
        }
        if (sec.parsedData.type === 'word_meanings') {
            return sec.parsedData.rows.slice(0, 3).map(r => r.join(' → ')).join(' · ')
                + (sec.parsedData.rows.length > 3 ? ' …' : '');
        }
        if (sec.parsedData.type === 'shabda_analysis') {
            return sec.parsedData.rows.slice(0, 3).map(r => r[0]).join(' · ')
                + (sec.parsedData.rows.length > 3 ? ' …' : '');
        }
        if (sec.parsedData.type === 'samasa') {
            return sec.parsedData.rows.slice(0, 3).map(r => r[0]).join(' · ')
                + (sec.parsedData.rows.length > 3 ? ' …' : '');
        }
        if (sec.parsedData.type === 'sandhi') {
            return sec.parsedData.rows.slice(0, 3).map(r => r[0]).join(' · ')
                + (sec.parsedData.rows.length > 3 ? ' …' : '');
        }
        if (sec.parsedData.type === 'dhatu') {
            const dhs = sec.parsedData.dhatus || [{ header: sec.parsedData.header || '' }];
            return dhs.map(d => d.header || '—').join(' · ');
        }
        return '';
    };

    const previewBadge = (sec) => {
        if (!sec.parsedData) return null;
        if (sec.parsedData.type === 'word_meanings') return `${sec.parsedData.rows.length} rows`;
        if (sec.parsedData.type === 'shabda_analysis') return `${sec.parsedData.rows.length} rows`;
        if (sec.parsedData.type === 'samasa') return `${sec.parsedData.rows.length} rows`;
        if (sec.parsedData.type === 'sandhi') return `${sec.parsedData.rows.length} rows`;
        if (sec.parsedData.type === 'dhatu') {
            const dhs = sec.parsedData.dhatus || [{ tables: sec.parsedData.tables || [] }];
            const lcount = dhs.reduce((s, d) => s + (d.tables || []).length, 0);
            return `${dhs.length} dhatu${dhs.length !== 1 ? 's' : ''}, ${lcount} lakara`;
        }
        return null;
    };

    return (
        <div className="bulk-overlay" onClick={e => { if (e.target === e.currentTarget) onClose(); }}>
            <div className="bulk-modal">
                <div className="bulk-modal-hdr">
                    <span className="bulk-modal-title">📋 Bulk Import Commentary</span>
                    <button className="bulk-close" onClick={onClose} aria-label="Close">✕</button>
                </div>
                <div className="bulk-modal-body">
                    <p className="bulk-hint">
                        Paste LLM-generated commentary below. Each section begins with <code>## SECTION_NAME</code> on its own line.
                        Use <strong>Validate &amp; Preview</strong> to check for errors before saving.
                        <br />
                        For <code>## DHATU</code>: an optional <code>NOTE: …</code> line adds a रूपसिद्धि note, and appending
                        {' '}<code>*</code> to a <code>LAKARA:</code> name (e.g. <code>LAKARA: लङ् लकारः *</code>) features that
                        lakara by default — all lakaras stay viewable via the "View all" popup.
                    </p>
                    <textarea
                        className="bulk-textarea"
                        value={text}
                        onChange={e => { setText(e.target.value); setParsed(null); setSavedOk(false); }}
                        placeholder={"## PADACCHEDA\nवन्दे गोविन्दम् आनन्द-ज्ञान-देहं पतिं श्रियः\n\n## ANVAYA\nअहं आनन्दज्ञानदेहं श्रियः पतिं गोविन्दं वन्दे ।\n\n## SHABDA\nअहं | — | — | अस्मद् | प्रथमा | एकवचन\nगोविन्दं | अकारान्त | पुँल्लिङ्ग | गोविन्द | द्वितीया | एकवचन\n\n## DHATU\nHEADER: वदिँ अभिवादनस्तुत्योः\nNOTE: वृतु वर्तने इति धातोः परस्मैपदिनः णिजन्तात् कर्तरि भूते लङि प्रथमपुरुषे बहुवचनान्तं अवर्तयन् इति रूपम् ॥\nLAKARA: लङ् लकारः *\nवन्दते | वन्देते | वन्दन्ते | प्र०\nवन्दसे | वन्देथे | वन्दध्वे | म०\nवन्दे | वन्दावहे | वन्दामहे | उ०"}
                        spellCheck={false}
                    />
                    <div className="bulk-actions">
                        <button className="bulk-btn-primary" onClick={handleValidate}>
                            Validate &amp; Preview
                        </button>
                        {hasSections && !hasErrors && !savedOk && (
                            <button className="bulk-btn-save" onClick={handleSave} disabled={saving}>
                                {saving ? 'Saving…' : `Save ${parsed.sections.length} section${parsed.sections.length !== 1 ? 's' : ''}`}
                            </button>
                        )}
                        {!savedOk && <button className="bulk-btn-secondary" onClick={onClose}>Cancel</button>}
                    </div>

                    {saveError && (
                        <div className="bulk-error-box" style={{ marginTop: '0.5rem' }}>
                            <div className="bulk-error-heading">⚠ Save failed:</div>
                            <div className="bulk-error-line">{saveError}</div>
                        </div>
                    )}

                    {parsed && (
                        <div className="bulk-results">
                            {hasErrors && (
                                <div className="bulk-error-box">
                                    <div className="bulk-error-heading">⚠ Fix the following issues before saving:</div>
                                    {parsed.errors.map((err, i) => (
                                        <div key={i} className="bulk-error-line">• {err}</div>
                                    ))}
                                </div>
                            )}
                            {savedOk && (
                                <div className="bulk-success" style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
                                    <span>✓ {parsed.sections.length} section{parsed.sections.length !== 1 ? 's' : ''} saved to GitHub successfully.</span>
                                    <button className="bulk-btn-secondary" onClick={onClose}>Close</button>
                                </div>
                            )}
                            {hasSections && (
                                <div className="bulk-preview">
                                    <div className="bulk-preview-hdr">
                                        {parsed.sections.length} section{parsed.sections.length !== 1 ? 's' : ''} ready:
                                    </div>
                                    {parsed.sections.map(sec => (
                                        <div key={sec.key} className="bulk-preview-item">
                                            <div className="bulk-preview-item-hdr">
                                                <span className="bulk-check">✓</span>
                                                <span className="bulk-section-title">{sec.title}</span>
                                                {previewBadge(sec) && <span className="bulk-badge">{previewBadge(sec)}</span>}
                                            </div>
                                            <div className="bulk-preview-item-body">{previewSummary(sec)}</div>
                                        </div>
                                    ))}
                                </div>
                            )}
                            {!hasErrors && !hasSections && (
                                <div className="bulk-error-box">
                                    <div className="bulk-error-line">No content found. Make sure sections are not empty.</div>
                                </div>
                            )}
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
}

function parseCommentaryContent(content) {
    try {
        const parsed = JSON.parse(content);
        if (parsed && parsed.type) return parsed;
    } catch (_) {}
    return null;
}

// Resolve the data backing a Manimanjari pane: either a verse field value (string)
// or a matched commentary row. Returns null when there is nothing to show.
//
// `match` can be a string or an array of strings — an array is needed when a pane's
// display title was renamed after data existed under the old title: new saves use
// the current title as commentary_type (see buildSaveHandler/BulkImportModal below),
// so matching on only the old substring would never find newly-saved content again,
// silently creating a duplicate "existing" every time (this exact bug happened to
// sanskrit_vyakhyana/मणिमञ्जरी-प्रकाशः — see its `match` array below).
function matchesPaneType(commentaryType, match) {
    const type = commentaryType || '';
    const candidates = Array.isArray(match) ? match : [match];
    return candidates.some(m => type.indexOf(m) !== -1);
}

function resolvePaneData(def, verse, commentaries) {
    if (def.paraText !== undefined) {
        const val = def.paraText || '';
        return val && String(val).trim() ? { kind: 'text', value: String(val) } : null;
    }
    if (def.field) {
        const val = verse ? verse[def.field] : '';
        return val && String(val).trim() ? { kind: 'text', value: String(val) } : null;
    }
    if (def.commObj) {
        const val = def.commObj.content || def.commObj.content_sanskrit || '';
        return val && String(val).trim() ? { kind: 'commentary', value: String(val) } : null;
    }
    const comm = (commentaries || []).find(c => matchesPaneType(c.commentary_type, def.match));
    return comm && (comm.content || '').trim() ? { kind: 'commentary', value: comm.content } : null;
}

// ── Rich Text Editor ──────────────────────────────────────────────────────────
function RichTextEditor({ initialValue, onChange, onInsertTable }) {
    const ref = useRef(null);
    const [tableMenuOpen, setTableMenuOpen] = useState(false);
    const savedRangeRef = useRef(null);
    const [fontColor, setFontColor] = useState('#7B1C1C');
    const [highlightColor, setHighlightColor] = useState('#FFF59D');

    useEffect(() => {
        if (ref.current) {
            ref.current.innerHTML = initialValue || '';
            ref.current.focus();
        }
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    // Close table menu when clicking outside
    useEffect(() => {
        if (!tableMenuOpen) return;
        const close = () => setTableMenuOpen(false);
        document.addEventListener('mousedown', close);
        return () => document.removeEventListener('mousedown', close);
    }, [tableMenuOpen]);

    const noBlur = (e) => e.preventDefault();

    const exec = (cmd, value = null) => {
        ref.current.focus();
        document.execCommand(cmd, false, value);
        onChange(ref.current.innerHTML);
    };

    // Native <input type="color"> steals focus (and with it, the contentEditable's
    // selection) the moment its picker opens, so the color is saved here — before
    // that happens — and restored right before applying it.
    const saveSelection = () => {
        const sel = window.getSelection();
        if (sel && sel.rangeCount > 0 && ref.current.contains(sel.anchorNode)) {
            savedRangeRef.current = sel.getRangeAt(0).cloneRange();
        }
    };

    const execWithSavedSelection = (cmd, value) => {
        ref.current.focus();
        if (savedRangeRef.current) {
            const sel = window.getSelection();
            sel.removeAllRanges();
            sel.addRange(savedRangeRef.current);
        }
        document.execCommand(cmd, false, value);
        onChange(ref.current.innerHTML);
    };

    const insertTable = (type) => {
        setTableMenuOpen(false);
        if (type === 'dhatu') {
            onInsertTable({ type: 'dhatu', dhatus: [{ header: '', tables: [{ lakara: '', rows: [['', '', '', ''], ['', '', '', ''], ['', '', '', '']] }] }] });
        } else if (type === 'shabda_analysis') {
            const SHABDA_HEADERS = ['पदम्', 'अन्तः', 'लिङ्गम्', 'शब्दः', 'विभक्तिः', 'वचनम्'];
            onInsertTable({ type: 'shabda_analysis', headers: SHABDA_HEADERS, rows: [['', '', '', '', '', ''], ['', '', '', '', '', '']] });
        } else if (type === 'samasa') {
            onInsertTable({ type: 'samasa', headers: ['समासपदम्', 'अवयवाः', 'समासप्रकारः'], rows: [['', '', ''], ['', '', '']] });
        } else if (type === 'sandhi') {
            onInsertTable({ type: 'sandhi', headers: ['सन्धिपदम्', 'शब्दौ', 'सन्धिप्रकारः'], rows: [['', '', ''], ['', '', '']] });
        } else {
            onInsertTable({ type: 'word_meanings', rows: [['', '', ''], ['', '', '']] });
        }
    };

    return (
        <div className="rte-wrapper">
            <div className="rte-toolbar">
                <button type="button" className="rte-btn" onMouseDown={noBlur} onClick={() => exec('bold')} title="Bold"><b>B</b></button>
                <button type="button" className="rte-btn" onMouseDown={noBlur} onClick={() => exec('italic')} title="Italic"><i>I</i></button>
                <button type="button" className="rte-btn" onMouseDown={noBlur} onClick={() => exec('underline')} title="Underline"><u>U</u></button>
                <button type="button" className="rte-btn" onMouseDown={noBlur} onClick={() => exec('strikeThrough')} title="Strikethrough"><s>S</s></button>
                <span className="rte-sep" />
                <button type="button" className="rte-btn" onMouseDown={noBlur} onClick={() => exec('insertUnorderedList')} title="Bullet list">• List</button>
                <button type="button" className="rte-btn" onMouseDown={noBlur} onClick={() => exec('insertOrderedList')} title="Numbered list">1. List</button>
                <span className="rte-sep" />
                <button type="button" className="rte-btn rte-btn-align" onMouseDown={noBlur} onClick={() => exec('justifyLeft')} title="Align left">⊢</button>
                <button type="button" className="rte-btn rte-btn-align" onMouseDown={noBlur} onClick={() => exec('justifyCenter')} title="Align center">≡</button>
                <button type="button" className="rte-btn rte-btn-align" onMouseDown={noBlur} onClick={() => exec('justifyRight')} title="Align right">⊣</button>
                <button type="button" className="rte-btn rte-btn-align" onMouseDown={noBlur} onClick={() => exec('justifyFull')} title="Justify">≣</button>
                <span className="rte-sep" />
                <label className="rte-color-swatch" title="Text color — select text first, then pick a color">
                    <span className="rte-color-swatch-icon">A</span>
                    <span className="rte-color-swatch-bar" style={{ background: fontColor }} />
                    <input
                        type="color"
                        value={fontColor}
                        onMouseDown={saveSelection}
                        onChange={(e) => { setFontColor(e.target.value); execWithSavedSelection('foreColor', e.target.value); }}
                    />
                </label>
                <label className="rte-color-swatch" title="Highlight color — select text first, then pick a color">
                    <span className="rte-color-swatch-icon">🖊</span>
                    <span className="rte-color-swatch-bar" style={{ background: highlightColor }} />
                    <input
                        type="color"
                        value={highlightColor}
                        onMouseDown={saveSelection}
                        onChange={(e) => { setHighlightColor(e.target.value); execWithSavedSelection('hiliteColor', e.target.value); }}
                    />
                </label>
                <button type="button" className="rte-btn" onMouseDown={noBlur} onClick={() => exec('insertText', '\t')} title="Insert tab">⇥ Tab</button>
                <span className="rte-sep" />
                <span className="rte-table-wrap" style={{ position: 'relative' }}>
                    <button
                        type="button"
                        className="rte-btn"
                        onMouseDown={noBlur}
                        onClick={(e) => { e.stopPropagation(); setTableMenuOpen(v => !v); }}
                        title="Insert table"
                    >⊞ Table ▾</button>
                    {tableMenuOpen && (
                        <div className="rte-table-menu" onMouseDown={e => e.stopPropagation()}>
                            <button type="button" onClick={() => insertTable('word_meanings')}>Word meanings (2 col)</button>
                            <button type="button" onClick={() => insertTable('shabda_analysis')}>Shabda analysis (6 col)</button>
                            <button type="button" onClick={() => insertTable('samasa')}>Samasa (3 col)</button>
                            <button type="button" onClick={() => insertTable('sandhi')}>Sandhi (3 col)</button>
                            <button type="button" onClick={() => insertTable('dhatu')}>Dhatu conjugation</button>
                        </div>
                    )}
                </span>
            </div>
            <div
                ref={ref}
                contentEditable
                suppressContentEditableWarning
                className="rte-content"
                onInput={() => onChange(ref.current.innerHTML)}
                onKeyDown={(e) => {
                    if (e.key === 'Tab') {
                        e.preventDefault();
                        document.execCommand('insertText', false, '    ');
                        onChange(ref.current.innerHTML);
                    }
                }}
            />
        </div>
    );
}

// ── Table Editor (for word_meanings / grammar JSON panes) ──────────────────────
function TableEditor({ tableData, onChange, onSwitchToText }) {
    const [rows, setRows] = useState(() => (tableData.rows || [['', '']]).map(r => [...r]));
    const colCount = rows[0]?.length || 2;
    const focusedCellRef = useRef(null);

    const update = (next) => {
        setRows(next);
        onChange({ ...tableData, rows: next });
    };

    const updateCell = (ri, ci, val) =>
        update(rows.map((r, i) => i === ri ? r.map((c, j) => j === ci ? val : c) : r));

    const addRow = () => update([...rows, new Array(colCount).fill('')]);
    const addCol = () => update(rows.map(r => [...r, '']));
    const delRow = (ri) => { if (rows.length > 1) update(rows.filter((_, i) => i !== ri)); };
    const delCol = (ci) => { if (colCount > 1) update(rows.map(r => r.filter((_, j) => j !== ci))); };

    const applyBold = () => {
        const el = focusedCellRef.current;
        if (!el) return;
        const start = el.selectionStart;
        const end = el.selectionEnd;
        if (start === end) return;
        const ri = parseInt(el.dataset.ri);
        const ci = parseInt(el.dataset.ci);
        const val = rows[ri][ci];
        const newVal = val.slice(0, start) + '<b>' + val.slice(start, end) + '</b>' + val.slice(end);
        const newRows = rows.map((r, i) => i === ri ? r.map((c, j) => j === ci ? newVal : c) : r);
        setRows(newRows);
        onChange({ ...tableData, rows: newRows });
        setTimeout(() => { el.focus(); el.setSelectionRange(start + 3, end + 3); }, 0);
    };

    return (
        <div className="tbl-editor">
            <div className="tbl-toolbar">
                <button type="button" className="tbl-btn" onMouseDown={e => e.preventDefault()} onClick={applyBold}><b>B</b></button>
                <span className="rte-sep" />
                <button type="button" className="tbl-btn" onClick={addRow}>+ Row</button>
                <button type="button" className="tbl-btn" onClick={addCol}>+ Column</button>
                <button type="button" className="tbl-btn tbl-btn-alt" onClick={onSwitchToText}>Switch to text</button>
            </div>
            <div className="tbl-scroll">
                <table className="tbl-edit-table">
                    <thead>
                        <tr>
                            {Array.from({ length: colCount }).map((_, ci) => (
                                <th key={ci}>
                                    <button type="button" className="tbl-del-btn" onClick={() => delCol(ci)} title="Delete column">✕ col</button>
                                </th>
                            ))}
                            <th></th>
                        </tr>
                    </thead>
                    <tbody>
                        {rows.map((row, ri) => (
                            <tr key={ri}>
                                {row.map((cell, ci) => (
                                    <td key={ci}>
                                        <textarea
                                            className="tbl-cell-input"
                                            value={cell}
                                            onChange={e => updateCell(ri, ci, e.target.value)}
                                            onFocus={e => { focusedCellRef.current = e.target; }}
                                            onClick={e => { focusedCellRef.current = e.target; }}
                                            data-ri={ri}
                                            data-ci={ci}
                                            rows={2}
                                        />
                                    </td>
                                ))}
                                <td className="tbl-row-del">
                                    <button type="button" className="tbl-del-btn" onClick={() => delRow(ri)} title="Delete row">✕ row</button>
                                </td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>
        </div>
    );
}

// ── Dhatu Editor (nested sub-tables, supports multiple dhatu groups) ──────────
function DhatuEditor({ tableData, onChange, onSwitchToText }) {
    // Normalise: support old { header, tables } and new { dhatus: [{header, note, primaryLakara, tables}] }
    const initDhatus = tableData.dhatus
        || [{ header: tableData.header || '', note: tableData.note || '', primaryLakara: tableData.primaryLakara, tables: (tableData.tables || [{ lakara: '', rows: [['', '', '', '']] }]).map(t => ({ ...t, rows: t.rows.map(r => [...r]) })) }];

    const [dhatus, setDhatus] = useState(() =>
        initDhatus.map(d => ({
            header: d.header || '',
            note: d.note || '',
            primaryLakara: Number.isInteger(d.primaryLakara) ? d.primaryLakara : 0,
            tables: (d.tables || []).map(t => ({ ...t, rows: t.rows.map(r => [...r]) })),
        }))
    );
    const focusedCellRef = useRef(null);

    const notify = (ds) => onChange({ ...tableData, type: 'dhatu', dhatus: ds });

    const updDhatuHeader = (di, v) => { const n = dhatus.map((d, i) => i === di ? { ...d, header: v } : d); setDhatus(n); notify(n); };
    const updDhatuNote = (di, v) => { const n = dhatus.map((d, i) => i === di ? { ...d, note: v } : d); setDhatus(n); notify(n); };
    const setPrimaryLakara = (di, ti) => { const n = dhatus.map((d, i) => i === di ? { ...d, primaryLakara: ti } : d); setDhatus(n); notify(n); };
    const updLakara = (di, ti, v) => { const n = dhatus.map((d, i) => i !== di ? d : { ...d, tables: d.tables.map((t, j) => j === ti ? { ...t, lakara: v } : t) }); setDhatus(n); notify(n); };
    const updCell = (di, ti, ri, ci, v) => {
        const n = dhatus.map((d, i) => i !== di ? d : { ...d, tables: d.tables.map((t, j) => j !== ti ? t : { ...t, rows: t.rows.map((r, k) => k !== ri ? r : r.map((c, l) => l === ci ? v : c)) }) });
        setDhatus(n); notify(n);
    };
    const addRow = (di, ti) => { const cols = dhatus[di].tables[ti].rows[0]?.length || 4; const n = dhatus.map((d, i) => i !== di ? d : { ...d, tables: d.tables.map((t, j) => j !== ti ? t : { ...t, rows: [...t.rows, new Array(cols).fill('')] }) }); setDhatus(n); notify(n); };
    const addCol = (di, ti) => { const n = dhatus.map((d, i) => i !== di ? d : { ...d, tables: d.tables.map((t, j) => j !== ti ? t : { ...t, rows: t.rows.map(r => [...r, '']) }) }); setDhatus(n); notify(n); };
    const delRow = (di, ti, ri) => { if (dhatus[di].tables[ti].rows.length <= 1) return; const n = dhatus.map((d, i) => i !== di ? d : { ...d, tables: d.tables.map((t, j) => j !== ti ? t : { ...t, rows: t.rows.filter((_, k) => k !== ri) }) }); setDhatus(n); notify(n); };
    const delCol = (di, ti, ci) => { if ((dhatus[di].tables[ti].rows[0]?.length || 1) <= 1) return; const n = dhatus.map((d, i) => i !== di ? d : { ...d, tables: d.tables.map((t, j) => j !== ti ? t : { ...t, rows: t.rows.map(r => r.filter((_, k) => k !== ci)) }) }); setDhatus(n); notify(n); };
    const addSubTable = (di) => { const cols = dhatus[di].tables[0]?.rows[0]?.length || 4; const n = dhatus.map((d, i) => i !== di ? d : { ...d, tables: [...d.tables, { lakara: '', rows: [new Array(cols).fill('')] }] }); setDhatus(n); notify(n); };
    const delTable = (di, ti) => {
        if (dhatus[di].tables.length <= 1) return;
        const n = dhatus.map((d, i) => {
            if (i !== di) return d;
            const tables = d.tables.filter((_, j) => j !== ti);
            const primaryLakara = d.primaryLakara >= tables.length ? 0 : (d.primaryLakara > ti ? d.primaryLakara - 1 : d.primaryLakara);
            return { ...d, tables, primaryLakara };
        });
        setDhatus(n); notify(n);
    };
    const addDhatu = () => { const n = [...dhatus, { header: '', note: '', primaryLakara: 0, tables: [{ lakara: '', rows: [['', '', '', ''], ['', '', '', ''], ['', '', '', '']] }] }]; setDhatus(n); notify(n); };
    const delDhatu = (di) => { if (dhatus.length <= 1) return; const n = dhatus.filter((_, i) => i !== di); setDhatus(n); notify(n); };

    const applyBold = () => {
        const el = focusedCellRef.current;
        if (!el) return;
        const start = el.selectionStart, end = el.selectionEnd;
        if (start === end) return;
        const di = parseInt(el.dataset.di), ti = parseInt(el.dataset.ti), ri = parseInt(el.dataset.ri), ci = parseInt(el.dataset.ci);
        const val = dhatus[di].tables[ti].rows[ri][ci];
        const newVal = val.slice(0, start) + '<b>' + val.slice(start, end) + '</b>' + val.slice(end);
        const n = dhatus.map((d, i) => i !== di ? d : { ...d, tables: d.tables.map((t, j) => j !== ti ? t : { ...t, rows: t.rows.map((r, k) => k !== ri ? r : r.map((c, l) => l === ci ? newVal : c)) }) });
        setDhatus(n); notify(n);
        setTimeout(() => { el.focus(); el.setSelectionRange(start + 3, end + 3); }, 0);
    };

    return (
        <div className="tbl-editor">
            <div className="tbl-toolbar">
                <button type="button" className="tbl-btn" onMouseDown={e => e.preventDefault()} onClick={applyBold}><b>B</b></button>
                <span className="rte-sep" />
                <button type="button" className="tbl-btn" onClick={addDhatu}>+ Add Dhatu</button>
                <button type="button" className="tbl-btn tbl-btn-alt" onClick={onSwitchToText}>Switch to text</button>
            </div>
            {dhatus.map((dhatu, di) => (
                <div key={di} style={{ border: '1px solid var(--border-color)', borderRadius: '6px', padding: '0.7rem', marginBottom: '1rem' }}>
                    <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'flex-end', marginBottom: '0.6rem' }}>
                        <div style={{ flex: 1 }}>
                            <div className="tbl-field-label">Header / Root info</div>
                            <input
                                type="text"
                                className="tbl-header-input"
                                value={dhatu.header}
                                onChange={e => updDhatuHeader(di, e.target.value)}
                                placeholder="e.g., भू सत्तायाम् (परस्मैपदी, भ्वादिगणः)"
                            />
                        </div>
                        <div style={{ display: 'flex', gap: '0.3rem', paddingBottom: '0.1rem' }}>
                            <button type="button" className="tbl-btn tbl-btn-sm" onClick={() => addSubTable(di)}>+ Lakara</button>
                            {dhatus.length > 1 && (
                                <button type="button" className="tbl-del-btn" onClick={() => delDhatu(di)} title="Remove this dhatu">✕ dhatu</button>
                            )}
                        </div>
                    </div>
                    <div style={{ marginBottom: '0.6rem' }}>
                        <div className="tbl-field-label">रूपसिद्धिः / Note (shown above the featured lakara)</div>
                        <textarea
                            className="tbl-header-input"
                            value={dhatu.note}
                            onChange={e => updDhatuNote(di, e.target.value)}
                            rows={2}
                            placeholder="वृतु वर्तने इति धातोः परस्मैपदिनः णिजन्तात् कर्तरि भूते लङि प्रथमपुरुषे बहुवचनान्तं अवर्तयन् इति रूपम् ॥"
                        />
                    </div>
                    {dhatu.tables.map((t, ti) => (
                        <div key={ti} className="dhatu-subtable">
                            <div className="dhatu-subtable-head">
                                <input
                                    type="text"
                                    className="tbl-lakara-input"
                                    value={t.lakara}
                                    onChange={e => updLakara(di, ti, e.target.value)}
                                    placeholder="Lakara (e.g., लट् लकारः)"
                                />
                                <div style={{ display: 'flex', gap: '0.3rem' }}>
                                    <button
                                        type="button"
                                        className={`tbl-btn tbl-btn-sm${dhatu.primaryLakara === ti ? ' tbl-btn-primary-active' : ''}`}
                                        onClick={() => setPrimaryLakara(di, ti)}
                                        title="Feature this lakara by default (others viewable via 'View all' popup)"
                                    >{dhatu.primaryLakara === ti ? '★ Featured' : '☆ Feature'}</button>
                                    <button type="button" className="tbl-btn tbl-btn-sm" onClick={() => addRow(di, ti)}>+ Row</button>
                                    <button type="button" className="tbl-btn tbl-btn-sm" onClick={() => addCol(di, ti)}>+ Col</button>
                                    {dhatu.tables.length > 1 && (
                                        <button type="button" className="tbl-del-btn" onClick={() => delTable(di, ti)}>✕ table</button>
                                    )}
                                </div>
                            </div>
                            <div className="tbl-scroll">
                                <table className="tbl-edit-table">
                                    <thead>
                                        <tr>
                                            {Array.from({ length: t.rows[0]?.length || 4 }).map((_, ci) => (
                                                <th key={ci}>
                                                    <button type="button" className="tbl-del-btn" onClick={() => delCol(di, ti, ci)}>✕ col</button>
                                                </th>
                                            ))}
                                            <th></th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {t.rows.map((row, ri) => (
                                            <tr key={ri}>
                                                {row.map((cell, ci) => (
                                                    <td key={ci}>
                                                        <textarea
                                                            className="tbl-cell-input"
                                                            value={cell}
                                                            onChange={e => updCell(di, ti, ri, ci, e.target.value)}
                                                            onFocus={e => { focusedCellRef.current = e.target; }}
                                                            onClick={e => { focusedCellRef.current = e.target; }}
                                                            data-di={di}
                                                            data-ti={ti}
                                                            data-ri={ri}
                                                            data-ci={ci}
                                                            rows={2}
                                                        />
                                                    </td>
                                                ))}
                                                <td className="tbl-row-del">
                                                    <button type="button" className="tbl-del-btn" onClick={() => delRow(di, ti, ri)}>✕ row</button>
                                                </td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        </div>
                    ))}
                </div>
            ))}
        </div>
    );
}

// ── Smart Editor: auto-detects table JSON vs rich text ─────────────────────────
function SmartEditor({ rawValue, onDraftChange }) {
    const parsed = (() => {
        try {
            const p = JSON.parse(rawValue);
            return p && (p.type === 'word_meanings' || p.type === 'shabda_analysis' || p.type === 'grammar' || p.type === 'dhatu' || p.type === 'samasa' || p.type === 'sandhi') ? p : null;
        } catch (_) { return null; }
    })();

    const [mode, setMode] = useState(parsed ? 'table' : 'rich');
    const [tableData, setTableData] = useState(parsed || { type: 'word_meanings', rows: [['', '']] });

    const handleTableChange = (data) => { setTableData(data); onDraftChange(JSON.stringify(data)); };

    const handleInsertTable = (tData) => {
        setTableData(tData);
        setMode('table');
        onDraftChange(JSON.stringify(tData));
    };

    if (mode === 'table') {
        if (tableData.type === 'dhatu') {
            return (
                <DhatuEditor
                    tableData={tableData}
                    onChange={handleTableChange}
                    onSwitchToText={() => { setMode('rich'); onDraftChange(''); }}
                />
            );
        }
        return (
            <TableEditor
                tableData={tableData}
                onChange={handleTableChange}
                onSwitchToText={() => { setMode('rich'); onDraftChange(''); }}
            />
        );
    }
    return (
        <RichTextEditor
            initialValue={rawValue}
            onChange={onDraftChange}
            onInsertTable={handleInsertTable}
        />
    );
}

// ── Collapsible Pane ───────────────────────────────────────────────────────────
function CollapsiblePane({ id, title, isOpen, onToggle, hasData, rawText, onSave, onEditRequested, children }) {
    const [editing, setEditing] = useState(false);
    const [draft, setDraft] = useState('');
    const [saving, setSaving] = useState(false);
    const [saveError, setSaveError] = useState('');

    const startEdit = (e) => {
        e.stopPropagation();
        const doEdit = () => {
            setDraft(rawText || '');
            setEditing(true);
            if (!isOpen) onToggle();
        };
        if (onEditRequested) { onEditRequested(doEdit); } else { doEdit(); }
    };

    const cancelEdit = () => setEditing(false);

    const saveEdit = async () => {
        if (!onSave) return;
        setSaving(true);
        setSaveError('');
        try {
            await onSave(draft);
            setEditing(false);
        } catch (e) {
            setSaveError(e.message || 'Save failed');
        } finally {
            setSaving(false);
        }
    };

    return (
        <div id={id} className="mm-pane">
            <button
                className={`mm-pane-header${!isOpen ? ' mm-pane-header-collapsed' : ''}`}
                onClick={editing ? undefined : onToggle}
                aria-expanded={isOpen}
            >
                <span className="mm-pane-title">॥ {title} ॥</span>
                <span style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                    {editing ? (
                        <>
                            <span
                                className="mm-pane-header-save"
                                role="button"
                                title="Save"
                                onClick={(e) => { e.stopPropagation(); saveEdit(); }}
                            >{saving ? 'Saving…' : '✓ Save'}</span>
                            <span
                                className="mm-pane-header-cancel"
                                role="button"
                                title="Cancel"
                                onClick={(e) => { e.stopPropagation(); cancelEdit(); }}
                            >✕</span>
                        </>
                    ) : (
                        <>
                            <span
                                className="mm-edit-btn"
                                role="button"
                                title="Edit"
                                onClick={startEdit}
                            >✎</span>
                            <span className="mm-pane-chevron">{isOpen ? '▲' : '▼'}</span>
                        </>
                    )}
                </span>
            </button>
            {isOpen && (
                <div className="mm-pane-content">
                    {editing ? (
                        <div className="mm-editor">
                            <SmartEditor rawValue={rawText || ''} onDraftChange={setDraft} />
                            {saveError && <div className="auth-error" style={{ margin: '0.3rem 0' }}>{saveError}</div>}
                            <div className="mm-editor-actions">
                                <button className="mm-editor-save" onClick={saveEdit} disabled={saving}>
                                    {saving ? 'Saving…' : 'Save'}
                                </button>
                                <button className="mm-editor-cancel" onClick={cancelEdit}>Cancel</button>
                            </div>
                        </div>
                    ) : (
                        hasData ? children : <span className="mm-pane-empty">— वक्ष्यते —</span>
                    )}
                </div>
            )}
        </div>
    );
}

const HTML_TAG_RE = /<[a-zA-Z]/;

function renderCell(text) {
    if (!text) return '';
    const resolved = resolveRichText(String(text));
    if (HTML_TAG_RE.test(resolved) || resolved.includes('<span') || resolved.includes('<a')) {
        return <span dangerouslySetInnerHTML={{ __html: resolved }} />;
    }
    return resolved;
}

function WordMeaningsTable({ rows }) {
    const cellBorder = '1px solid var(--border-color)';
    return (
        <div style={{ overflowX: 'auto', border: cellBorder, borderRadius: '6px', overflow: 'hidden' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '1.167rem' }}>
                <thead>
                    <tr style={{ background: 'var(--cream-dark, #F0E8DB)' }}>
                        <th style={{ padding: '0.4rem 0.9rem', border: cellBorder, fontFamily: 'var(--font-sanskrit)', textAlign: 'left', color: 'var(--color-maroon)', fontWeight: 700, width: '28%' }}>पदम्</th>
                        <th style={{ padding: '0.4rem 0.9rem', border: cellBorder, fontFamily: 'var(--font-sanskrit)', textAlign: 'left', color: 'var(--color-maroon)', fontWeight: 700, width: '36%' }}>अर्थः (कन्नड)</th>
                        <th style={{ padding: '0.4rem 0.9rem', border: cellBorder, fontFamily: 'var(--font-sanskrit)', textAlign: 'left', color: 'var(--color-maroon)', fontWeight: 700 }}>अर्थः (संस्कृत)</th>
                    </tr>
                </thead>
                <tbody>
                    {rows.map((row, i) => (
                        <tr key={i} style={{ background: i % 2 === 0 ? '#fff4e2' : '#fff' }}>
                            <td style={{ padding: '0.45rem 0.9rem', fontWeight: 600, color: 'var(--ink-mid, #4A3728)', border: cellBorder, fontFamily: 'var(--font-sanskrit)', whiteSpace: 'pre-wrap' }}>
                                {renderCell(row[0])}
                            </td>
                            <td style={{ padding: '0.45rem 0.9rem', border: cellBorder, fontFamily: 'var(--font-kannada)', color: '#2A1E10' }}>
                                {renderCell(row[1])}
                            </td>
                            <td style={{ padding: '0.45rem 0.9rem', border: cellBorder, fontFamily: 'var(--font-sanskrit)', color: '#2A1E10' }}>
                                {renderCell(row[2])}
                            </td>
                        </tr>
                    ))}
                </tbody>
            </table>
        </div>
    );
}

function GrammarTable({ rows }) {
    return (
        <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '1.167rem' }}>
                <tbody>
                    {rows.map((row, i) => (
                        <tr key={i} style={{ background: i % 2 === 0 ? '#F8F3EE' : '#fff' }}>
                            <td style={{ padding: '0.4rem 0.9rem', fontWeight: 600, color: 'var(--ink, #1E1510)', borderRight: '1px solid #E0D8CE', borderBottom: '1px solid #E0D8CE', minWidth: '120px', fontFamily: 'var(--font-sanskrit)' }}>
                                {renderCell(row[0])}
                            </td>
                            <td style={{ padding: '0.4rem 0.9rem', borderBottom: '1px solid #E0D8CE', fontFamily: 'var(--font-sanskrit)', color: 'var(--color-subheading-hero)' }}>
                                {renderCell(row[1])}
                            </td>
                        </tr>
                    ))}
                </tbody>
            </table>
        </div>
    );
}

function ShabdaTable({ headers, rows }) {
    return (
        <div style={{ overflowX: 'auto', border: '1px solid var(--border-color)', borderRadius: '6px', overflow: 'hidden' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '1.167rem' }}>
                <thead>
                    <tr style={{ background: 'var(--cream-dark, #F0E8DB)' }}>
                        {(headers || []).map((h, i) => (
                            <th key={i} style={{ padding: '0.4rem 0.6rem', border: '1px solid var(--border-color)', fontFamily: 'var(--font-sanskrit)', textAlign: 'left', color: 'var(--color-maroon)', fontWeight: 700, whiteSpace: 'nowrap' }}>
                                {h}
                            </th>
                        ))}
                    </tr>
                </thead>
                <tbody>
                    {rows.map((row, i) => (
                        <tr key={i} style={{ background: i % 2 === 0 ? '#fff4e2' : '#fff' }}>
                            {row.map((cell, j) => (
                                <td key={j} style={{ padding: '0.4rem 0.65rem', border: `1px solid var(--border-color)`, fontFamily: 'var(--font-sanskrit)', textAlign: 'left', color: j === 0 ? 'var(--color-maroon)' : '#2A1E10', fontWeight: j === 0 ? 600 : 400 }}>
                                    {renderCell(cell)}
                                </td>
                            ))}
                        </tr>
                    ))}
                </tbody>
            </table>
        </div>
    );
}

// ── Auto-generated Dhatu Rupa (verb conjugation) panel, shown inline for verses ──
// that carry a `dhatu_baseindex` (Dhatupatha roots). Distinct from the manually
// authored `LakaraTable`/`DhatuTables` above, which render a commentary pane's
// hand-entered "## DHATU" table.
const DHATU_LAKARA_NAMES = {
    plat: 'लट् लकारः (वर्तमानकालः)',
    plit: 'लिट् लकारः (परोक्षभूतः)',
    plut: 'लुट् लकारः (अनद्यतनभविष्यत्)',
    plrut: 'लृट् लकारः (सामान्यभविष्यत्)',
    plot: 'लोट् लकारः (आज्ञार्थः)',
    plang: 'लङ् लकारः (अनद्यतनभूतः)',
    pvidhiling: 'विधिलिङ् लकारः',
    pashirling: 'आशीर्लिङ् लकारः',
    plung: 'लुङ् लकारः (सामान्यभूतः)',
    plrung: 'लृङ् लकारः (क्रियातिपत्तिः)',
};
const DHATU_LAKARA_ORDER = Object.keys(DHATU_LAKARA_NAMES);

const DHATU_CATEGORY_LABELS = {
    shuddha_kartari: 'कर्तरि',
    shuddha_karmani: 'भावकर्मणोः',
    shuddha_krut: 'कृदन्तः',
    san_kartari: 'सन्नन्ते-कर्तरि',
    san_karmani: 'सन्नन्ते-भावकर्मणोः',
    san_krut: 'सन्नन्ते-कृदन्तः',
    nich_kartari: 'णिजन्ते-कर्तरि',
    nich_karmani: 'णिजन्ते-भावकर्मणोः',
    nich_krut: 'णिजन्ते-कृदन्तः',
    yang_kartari: 'यङन्ते-कर्तरि',
    yang_karmani: 'यङन्ते-भावकर्मणोः',
    yang_krut: 'यङन्ते-कृदन्तः',
    yangluk_kartari: 'यङ्लुगन्ते-कर्तरि',
    yangluk_karmani: 'यङ्लुगन्ते-भावकर्मणोः',
    yangluk_krut: 'यङ्लुगन्ते-कृदन्तः',
};
const DHATU_CATEGORY_ORDER = Object.keys(DHATU_CATEGORY_LABELS);

// category key -> live-engine parameters (sanadiKey mirrors the san/nich/yang/yangluk
// prefix on the key; prayoga/krut decide which Vyakarana method to call).
const DHATU_CATEGORY_ENGINE_PARAMS = {};
for (const key of DHATU_CATEGORY_ORDER) {
    const [stem, voice] = key.split('_');
    const sanadiKey = stem === 'shuddha' ? null : stem;
    DHATU_CATEGORY_ENGINE_PARAMS[key] = voice === 'krut'
        ? { sanadiKey, krut: true }
        : { sanadiKey, prayoga: voice === 'kartari' ? 'Kartari' : 'Karmani' };
}

function AutoLakaraTable({ lakaraKey, forms }) {
    const rows = [
        { label: 'प्रथमपुरुषः', cells: forms.slice(0, 3) },
        { label: 'मध्यमपुरुषः', cells: forms.slice(3, 6) },
        { label: 'उत्तमपुरुषः', cells: forms.slice(6, 9) },
    ];
    return (
        <div style={{ marginBottom: '1.2rem' }}>
            <div style={{
                background: 'var(--cream-dark, #F0E8DB)', color: 'var(--color-maroon-dark, #702d2d)',
                fontWeight: 700, padding: '0.4rem 0.8rem', borderRadius: '6px 6px 0 0',
                fontFamily: 'var(--font-sanskrit)', fontSize: '1.07rem',
            }}>
                {DHATU_LAKARA_NAMES[lakaraKey] || lakaraKey}
            </div>
            <div style={{ overflowX: 'auto', border: '1px solid var(--border-color)', borderTop: 'none', borderRadius: '0 0 6px 6px' }}>
                <table style={{ width: '100%', tableLayout: 'fixed', borderCollapse: 'collapse', fontFamily: 'var(--font-sanskrit)', fontSize: '1.05rem' }}>
                    <colgroup>
                        <col style={{ width: '16%' }} />
                        <col style={{ width: '28%' }} />
                        <col style={{ width: '28%' }} />
                        <col style={{ width: '28%' }} />
                    </colgroup>
                    <thead>
                        <tr style={{ background: '#fff8ec' }}>
                            <th style={{ padding: '0.3rem 0.6rem', border: '1px solid var(--border-color)' }}></th>
                            <th style={{ padding: '0.3rem 0.6rem', border: '1px solid var(--border-color)' }}>एकवचनम्</th>
                            <th style={{ padding: '0.3rem 0.6rem', border: '1px solid var(--border-color)' }}>द्विवचनम्</th>
                            <th style={{ padding: '0.3rem 0.6rem', border: '1px solid var(--border-color)' }}>बहुवचनम्</th>
                        </tr>
                    </thead>
                    <tbody>
                        {rows.map((row, i) => (
                            <tr key={i} style={{ background: i % 2 === 0 ? '#fff4e2' : '#fff' }}>
                                <td style={{ padding: '0.35rem 0.6rem', border: '1px solid var(--border-color)', fontWeight: 600, color: 'var(--color-maroon)', wordBreak: 'break-word' }}>{row.label}</td>
                                {row.cells.map((cell, j) => (
                                    <td key={j} style={{ padding: '0.35rem 0.6rem', border: '1px solid var(--border-color)', wordBreak: 'break-word' }}>
                                        {(cell || '—').split(',').join(', ')}
                                    </td>
                                ))}
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>
        </div>
    );
}

function AutoKrutTable({ forms }) {
    const entries = Object.entries(forms || {});
    if (entries.length === 0) {
        return <p className="sanskrit" style={{ color: 'var(--color-text-light)' }}>अत्र कृदन्तरूपाणि न सिद्ध्यन्ति।</p>;
    }
    return (
        <div style={{ overflowX: 'auto', border: '1px solid var(--border-color)', borderRadius: '6px' }}>
            <table style={{ width: '100%', tableLayout: 'fixed', borderCollapse: 'collapse', fontFamily: 'var(--font-sanskrit)', fontSize: '1.05rem' }}>
                <colgroup>
                    <col style={{ width: '22%' }} />
                    <col style={{ width: '78%' }} />
                </colgroup>
                <thead>
                    <tr style={{ background: 'var(--cream-dark, #F0E8DB)' }}>
                        <th style={{ padding: '0.4rem 0.8rem', border: '1px solid var(--border-color)', textAlign: 'left', color: 'var(--color-maroon)' }}>प्रत्ययः</th>
                        <th style={{ padding: '0.4rem 0.8rem', border: '1px solid var(--border-color)', textAlign: 'left', color: 'var(--color-maroon)' }}>रूपम्</th>
                    </tr>
                </thead>
                <tbody>
                    {entries.map(([pratyaya, form], i) => (
                        <tr key={pratyaya} style={{ background: i % 2 === 0 ? '#fff4e2' : '#fff' }}>
                            <td style={{ padding: '0.35rem 0.8rem', border: '1px solid var(--border-color)', fontWeight: 600, wordBreak: 'break-word' }}>{pratyaya}</td>
                            <td style={{ padding: '0.35rem 0.8rem', border: '1px solid var(--border-color)', wordBreak: 'break-word' }}>{String(form).split(',').join(', ')}</td>
                        </tr>
                    ))}
                </tbody>
            </table>
        </div>
    );
}

// उपसर्गचयनम् — add/remove upasarga slots, mirroring ashtadhyayi.com's own composer.
function UpasargaComposer({ slots, onChange, onDisplay, onReset, busy, hasApplied }) {
    const addSlot = () => onChange([...slots, '']);
    const setSlot = (i, val) => onChange(slots.map((s, j) => (j === i ? val : s)));
    return (
        <div style={{
            border: '1px solid var(--border-color)', borderRadius: '8px', padding: '0.8rem 1rem',
            background: '#fff8ec', marginTop: '0.8rem',
        }}>
            <div className="sanskrit" style={{ fontWeight: 700, color: 'var(--color-maroon)', marginBottom: '0.5rem' }}>
                उपसर्गचयनम् (Compose with upasargas)
            </div>
            <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: '0.5rem' }}>
                {slots.map((val, i) => (
                    <span key={i} style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                        <select
                            value={val}
                            onChange={(e) => setSlot(i, e.target.value)}
                            className="sanskrit"
                            style={{ padding: '0.3rem 0.5rem', borderRadius: '5px', border: '1px solid var(--border-color)' }}
                        >
                            <option value="">—</option>
                            {UPASARGA_LIST.map((u) => <option key={u} value={u}>{u}</option>)}
                        </select>
                        {i < slots.length - 1 && <span>+</span>}
                    </span>
                ))}
                <button type="button" className="bulk-btn-secondary" onClick={addSlot} title="उपसर्गं योजयतु">+ उपसर्गः</button>
                <button type="button" className="bulk-btn-primary" onClick={onDisplay} disabled={busy}>
                    {busy ? 'गण्यते…' : 'परिणामं दर्शयतु (Display results)'}
                </button>
                {hasApplied && <button type="button" className="bulk-btn-secondary" onClick={onReset}>मूलरूपम् (Reset)</button>}
            </div>
            <p style={{ fontSize: '0.85rem', color: 'var(--color-text-light)', marginTop: '0.5rem', marginBottom: 0 }}>
                एतानि रूपाणि तत्क्षणं व्याकरण-अल्गोरिदमेन (Vidyut) उत्पाद्यन्ते, अतः अल्पापवादधातूनां (यथा दुर्लभधातवः) विषये स्वल्पभेदः सम्भवति।
                Generated live by a rule-based grammar engine — for the small minority of irregular roots it can occasionally miss a special-case rule.
            </p>
        </div>
    );
}

// The full conjugation panel: category tabs + upasarga composer + tables, shown
// inline on the verse page for any Dhatupatha root (a verse with dhatu_baseindex).
function DhatuConjugationPanel({ verse }) {
    const { getDhatuForms } = useDatabase();
    const [forms, setForms] = useState(null);
    const [category, setCategory] = useState('shuddha_kartari');
    const [upasargaSlots, setUpasargaSlots] = useState(['']);
    const [appliedUpasargas, setAppliedUpasargas] = useState([]);
    const [liveData, setLiveData] = useState(null);
    const [engineBusy, setEngineBusy] = useState(false);
    const [engineError, setEngineError] = useState('');

    const baseindex = verse.dhatu_baseindex;

    useEffect(() => {
        let cancelled = false;
        setForms(null);
        setAppliedUpasargas([]);
        setUpasargaSlots(['']);
        setLiveData(null);
        setEngineError('');
        getDhatuForms(baseindex).then((formsData) => {
            if (!cancelled) setForms(formsData || {});
        });
        return () => { cancelled = true; };
    }, [baseindex, getDhatuForms]);

    const availableCategories = useMemo(() => {
        if (!forms) return [];
        return DHATU_CATEGORY_ORDER.filter(k => forms[k]);
    }, [forms]);

    useEffect(() => {
        if (availableCategories.length && !availableCategories.includes(category)) {
            setCategory(availableCategories[0]);
        }
    }, [availableCategories, category]);

    const runLiveGeneration = useCallback(async (upasargas, cat) => {
        setEngineBusy(true);
        setEngineError('');
        try {
            const params = {
                aupadeshikaDeva: verse.padaccheda,
                ganaNumber: verse.chapter_number || Number((verse.dhatu_baseindex || '').split('.')[0]),
                upasargasDeva: upasargas,
                sanadiKey: DHATU_CATEGORY_ENGINE_PARAMS[cat]?.sanadiKey,
            };
            if (DHATU_CATEGORY_ENGINE_PARAMS[cat]?.krut) {
                const krutKeys = Object.keys(forms?.[cat] || KRUT_ENUM);
                const result = await generateKrutForms(params, krutKeys.filter(k => KRUT_ENUM[k]));
                setLiveData(result);
            } else {
                const prayoga = DHATU_CATEGORY_ENGINE_PARAMS[cat]?.prayoga || 'Kartari';
                const result = {};
                for (const lakaraKey of Object.keys(LAKARA_ENUM)) {
                    result[lakaraKey] = await generateLakaraForms(params, lakaraKey, prayoga);
                }
                setLiveData(result);
            }
        } catch (err) {
            setEngineError(err?.message || 'रूपोत्पादने त्रुटिः अभवत्। Something went wrong generating forms.');
            setLiveData(null);
        } finally {
            setEngineBusy(false);
        }
    }, [verse, forms]);

    const handleDisplay = () => {
        const chosen = upasargaSlots.map(s => s.trim()).filter(Boolean);
        setAppliedUpasargas(chosen);
        if (chosen.length === 0) { setLiveData(null); return; }
        runLiveGeneration(chosen, category);
    };

    const handleReset = () => {
        setUpasargaSlots(['']);
        setAppliedUpasargas([]);
        setLiveData(null);
        setEngineError('');
    };

    // Re-generate when switching category tabs while upasargas are already applied.
    useEffect(() => {
        if (appliedUpasargas.length > 0) runLiveGeneration(appliedUpasargas, category);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [category]);

    if (forms === null) {
        return <div className="text-center mt-md"><div className="spinner" /></div>;
    }
    if (availableCategories.length === 0) {
        return <p className="sanskrit text-center mt-md">अस्य धातोः रूपाणि अनुपलब्धानि। No conjugated forms available for this root.</p>;
    }

    const isKrut = category.endsWith('_krut');
    const isLive = appliedUpasargas.length > 0;
    const categoryData = isLive ? liveData : (forms && forms[category]);
    const headingText = isLive ? [...appliedUpasargas, verse.content_sanskrit].join(' + ') : verse.content_sanskrit;

    return (
        <div className="mt-md">
            <h2 className="sanskrit" style={{ color: 'var(--color-maroon)', fontSize: '1.3rem', marginBottom: '0.3rem' }}>॥ {headingText} ॥ धातुरूपाणि</h2>
            <section style={{ display: 'flex', flexWrap: 'wrap', gap: '0.4rem', marginTop: '0.6rem' }}>
                {availableCategories.map(k => (
                    <button
                        key={k}
                        onClick={() => setCategory(k)}
                        style={{
                            padding: '0.4rem 0.9rem', borderRadius: '999px', cursor: 'pointer',
                            fontFamily: 'var(--font-sanskrit)', fontSize: '0.97rem',
                            border: '1px solid var(--border-color)',
                            background: category === k ? 'var(--color-maroon, #935655)' : '#fff8ec',
                            color: category === k ? '#fff8f0' : 'var(--color-maroon-dark, #702d2d)',
                            fontWeight: category === k ? 700 : 500,
                        }}
                    >
                        {DHATU_CATEGORY_LABELS[k]}
                    </button>
                ))}
            </section>

            <UpasargaComposer
                slots={upasargaSlots}
                onChange={setUpasargaSlots}
                onDisplay={handleDisplay}
                onReset={handleReset}
                busy={engineBusy}
                hasApplied={isLive}
            />

            <section className="mt-md">
                {engineBusy ? (
                    <div className="text-center"><div className="spinner" /></div>
                ) : engineError ? (
                    <p className="sanskrit text-center" style={{ color: 'var(--red-color, #c00000)' }}>{engineError}</p>
                ) : isKrut ? (
                    <AutoKrutTable forms={categoryData} />
                ) : (
                    DHATU_LAKARA_ORDER.filter(lk => categoryData?.[lk]).map(lk => (
                        <AutoLakaraTable key={lk} lakaraKey={lk} forms={categoryData[lk]} />
                    ))
                )}
            </section>
        </div>
    );
}

// शब्दपाठः declension table — unlike dhatu forms, these come fully precomputed
// from the source data, so no live engine or upasarga composer is needed here.
const SHABDA_VIBHAKTI_NAMES = {
    prathama: 'प्रथमा', dvitiya: 'द्वितीया', tritiya: 'तृतीया', chaturthi: 'चतुर्थी',
    panchami: 'पञ्चमी', shashthi: 'षष्ठी', saptami: 'सप्तमी', sambodhana: 'सम्बोधनम्',
};
const SHABDA_VIBHAKTI_ORDER = Object.keys(SHABDA_VIBHAKTI_NAMES);
const SHABDA_LINGA_NAMES = { P: 'पुंलिङ्गम्', S: 'स्त्रीलिङ्गम्', N: 'नपुंसकलिङ्गम्', A: 'अव्ययम्' };

function ShabdaFormsPanel({ verse }) {
    const forms = verse.shabda_forms;
    if (!forms) return null;
    return (
        <div className="mt-md">
            <h2 className="sanskrit" style={{ color: 'var(--color-maroon)', fontSize: '1.3rem', marginBottom: '0.3rem' }}>
                ॥ {verse.content_sanskrit} ॥ शब्दरूपाणि
                {verse.shabda_linga && <span style={{ fontSize: '1rem', fontWeight: 500 }}> ({SHABDA_LINGA_NAMES[verse.shabda_linga] || verse.shabda_linga})</span>}
            </h2>
            <div style={{ overflowX: 'auto', border: '1px solid var(--border-color)', borderRadius: '6px', marginTop: '0.6rem' }}>
                <table style={{ width: '100%', tableLayout: 'fixed', borderCollapse: 'collapse', fontFamily: 'var(--font-sanskrit)', fontSize: '1.05rem' }}>
                    <colgroup>
                        <col style={{ width: '18%' }} />
                        <col style={{ width: '27.33%' }} />
                        <col style={{ width: '27.33%' }} />
                        <col style={{ width: '27.33%' }} />
                    </colgroup>
                    <thead>
                        <tr style={{ background: 'var(--cream-dark, #F0E8DB)' }}>
                            <th style={{ padding: '0.3rem 0.6rem', border: '1px solid var(--border-color)' }}></th>
                            <th style={{ padding: '0.3rem 0.6rem', border: '1px solid var(--border-color)' }}>एकवचनम्</th>
                            <th style={{ padding: '0.3rem 0.6rem', border: '1px solid var(--border-color)' }}>द्विवचनम्</th>
                            <th style={{ padding: '0.3rem 0.6rem', border: '1px solid var(--border-color)' }}>बहुवचनम्</th>
                        </tr>
                    </thead>
                    <tbody>
                        {SHABDA_VIBHAKTI_ORDER.filter(vk => forms[vk]).map((vk, i) => (
                            <tr key={vk} style={{ background: i % 2 === 0 ? '#fff4e2' : '#fff' }}>
                                <td style={{ padding: '0.35rem 0.6rem', border: '1px solid var(--border-color)', fontWeight: 600, color: 'var(--color-maroon)' }}>{SHABDA_VIBHAKTI_NAMES[vk]}</td>
                                {forms[vk].map((cell, j) => (
                                    <td key={j} style={{ padding: '0.35rem 0.6rem', border: '1px solid var(--border-color)', wordBreak: 'break-word' }}>
                                        {cell || '—'}
                                    </td>
                                ))}
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>
        </div>
    );
}

function LakaraTable({ t }) {
    return (
        <div style={{ marginBottom: '1rem' }}>
            <div style={{ fontSize: '1.087rem', fontWeight: 600, color: 'var(--sutra-color)', fontFamily: 'var(--font-sanskrit)', marginBottom: '0.25rem', padding: '0.2rem 0.5rem', background: 'rgba(245,121,3,0.08)', borderRadius: '4px' }}>
                {t.lakara}
            </div>
            <div style={{ overflowX: 'auto' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', fontFamily: 'var(--font-sanskrit)', fontSize: '1.167rem' }}>
                    <thead>
                        <tr style={{ background: 'var(--cream-dark, #F0E8DB)' }}>
                            <th style={{ padding: '0.3rem 0.5rem', border: '1px solid var(--border-color)', textAlign: 'left' }}>एकवचनं</th>
                            <th style={{ padding: '0.3rem 0.5rem', border: '1px solid var(--border-color)', textAlign: 'left' }}>द्विवचनं</th>
                            <th style={{ padding: '0.3rem 0.5rem', border: '1px solid var(--border-color)', textAlign: 'left' }}>बहुवचनं</th>
                            <th style={{ padding: '0.3rem 0.5rem', border: '1px solid var(--border-color)', textAlign: 'left', fontSize: '1.047rem' }}>पुरुषः</th>
                        </tr>
                    </thead>
                    <tbody>
                        {t.rows.map((row, ri) => (
                            <tr key={ri} style={{ background: ri % 2 === 0 ? '#FAF5EF' : '#fff' }}>
                                {row.map((cell, ci) => (
                                    <td key={ci} style={{ padding: '0.35rem 0.5rem', border: '1px solid #E8DDD0', textAlign: 'left', color: ci === 3 ? 'var(--sutra-color)' : 'var(--color-subheading-hero)', fontSize: ci === 3 ? '0.887rem' : undefined }}>
                                        {renderCell(cell)}
                                    </td>
                                ))}
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>
        </div>
    );
}

// Popup showing all lakaras for one dhatu group — opened via the "View all" button.
function DhatuAllLakarasModal({ dhatu, onClose }) {
    return (
        <div className="bulk-overlay" onClick={e => { if (e.target === e.currentTarget) onClose(); }}>
            <div className="bulk-modal">
                <div className="bulk-modal-hdr">
                    <span className="bulk-modal-title">{dhatu.header || 'धातुरूपाणि'} — सर्वे लकाराः</span>
                    <button className="bulk-close" onClick={onClose} aria-label="Close">✕</button>
                </div>
                <div className="bulk-modal-body">
                    {(dhatu.tables || []).map((t, ti) => <LakaraTable key={ti} t={t} />)}
                </div>
            </div>
        </div>
    );
}

function DhatuTables({ header, tables, dhatus }) {
    // Normalise: support old { header, tables } and new { dhatus: [{header, note, primaryLakara, tables}] }
    const groups = dhatus || [{ header: header || '', tables: tables || [] }];
    const [openPopupIdx, setOpenPopupIdx] = useState(null);
    return (
        <div>
            {groups.map((dhatu, gi) => {
                const allTables = dhatu.tables || [];
                const primaryIdx = Number.isInteger(dhatu.primaryLakara) && dhatu.primaryLakara < allTables.length ? dhatu.primaryLakara : 0;
                const primaryTable = allTables[primaryIdx];
                return (
                    <div key={gi} style={{ marginBottom: groups.length > 1 ? '1.8rem' : 0 }}>
                        {dhatu.header && (
                            <div style={{ fontSize: '1.167rem', fontWeight: 700, color: 'var(--color-maroon)', marginBottom: '0.6rem', fontFamily: 'var(--font-sanskrit)', borderBottom: '2px solid var(--border-color)', paddingBottom: '0.3rem' }}>
                                {dhatu.header}
                            </div>
                        )}
                        {dhatu.note && (
                            <div className="dhatu-note">{dhatu.note}</div>
                        )}
                        {primaryTable && <LakaraTable t={primaryTable} />}
                        {allTables.length > 1 && (
                            <button type="button" className="dhatu-viewall-btn" onClick={() => setOpenPopupIdx(gi)}>
                                सर्वे {allTables.length} लकाराः पश्यन्तु ▸
                            </button>
                        )}
                        {openPopupIdx === gi && (
                            <DhatuAllLakarasModal dhatu={dhatu} onClose={() => setOpenPopupIdx(null)} />
                        )}
                    </div>
                );
            })}
        </div>
    );
}

function HeaderedTable({ headers, rows }) {
    return (
        <div style={{ overflowX: 'auto', border: '1px solid var(--border-color)', borderRadius: '6px', overflow: 'hidden' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '1.167rem' }}>
                <thead>
                    <tr style={{ background: 'var(--cream-dark, #F0E8DB)' }}>
                        {(headers || []).map((h, i) => (
                            <th key={i} style={{ padding: '0.4rem 0.7rem', border: '1px solid var(--border-color)', fontFamily: 'var(--font-sanskrit)', textAlign: 'left', color: 'var(--color-maroon)', fontWeight: 700, whiteSpace: 'nowrap' }}>
                                {h}
                            </th>
                        ))}
                    </tr>
                </thead>
                <tbody>
                    {rows.map((row, i) => (
                        <tr key={i} style={{ background: i % 2 === 0 ? '#fff4e2' : '#fff' }}>
                            {row.map((cell, j) => (
                                <td key={j} style={{ padding: '0.4rem 0.7rem', border: '1px solid var(--border-color)', fontFamily: 'var(--font-sanskrit)', textAlign: 'left', color: j === 0 ? 'var(--color-maroon)' : '#2A1E10', fontWeight: j === 0 ? 600 : 400 }}>
                                    {renderCell(cell)}
                                </td>
                            ))}
                        </tr>
                    ))}
                </tbody>
            </table>
        </div>
    );
}

function CommentaryContent({ content }) {
    const navigate = useNavigate();
    const handleClick = (e) => {
        const anchor = e.target.closest('a');
        if (anchor) {
            const href = anchor.getAttribute('href');
            if (href && href.startsWith('#/')) {
                e.preventDefault();
                navigate(href.slice(1));
            }
        }
    };
    const parsed = parseCommentaryContent(content);
    if (!parsed) {
        if (!content) return null;
        // Resolve ashtadhyayi-com's <<sutra>> [[a.p.n]] citations and other pseudo-tags
        // over the WHOLE content before splitting into paragraphs — a citation can
        // otherwise get cut in half if its <<...>> and [[ref]] land on opposite sides
        // of a paragraph break.
        const resolvedContent = resolveRichText(String(content));
        const paragraphs = resolvedContent.split(/\n\s*\n/).filter(p => p.trim());
        return (
            <div className="commentary-text-container" onClick={handleClick}>
                {paragraphs.map((para, idx) => {
                    const resolved = para.replace(/\n/g, '<br />');
                    // A paragraph made of nothing but plain text (no real <b>/<span>/<a>/etc.
                    // survived resolution) renders as safely-escaped React text instead.
                    const isHtml = HTML_TAG_RE.test(resolved) || resolved.includes('<span') || resolved.includes('<a');
                    if (isHtml) {
                        return (
                            <p
                                key={idx}
                                className="commentary-para rte-output"
                                dangerouslySetInnerHTML={{ __html: hyphenateDevanagariHtml(resolved) }}
                            />
                        );
                    }
                    return (
                        <p key={idx} className="commentary-para" style={{ whiteSpace: 'pre-wrap' }}>
                            {hyphenateDevanagariText(resolved)}
                        </p>
                    );
                })}
            </div>
        );
    }
    if (parsed.type === 'word_meanings') return <WordMeaningsTable rows={parsed.rows} />;
    if (parsed.type === 'shabda_analysis') return <ShabdaTable headers={parsed.headers} rows={parsed.rows} />;
    if (parsed.type === 'samasa') return <HeaderedTable headers={parsed.headers} rows={parsed.rows} />;
    if (parsed.type === 'sandhi') return <HeaderedTable headers={parsed.headers} rows={parsed.rows} />;
    if (parsed.type === 'grammar') return <GrammarTable rows={parsed.rows} />;
    if (parsed.type === 'dhatu') return <DhatuTables header={parsed.header} tables={parsed.tables} dhatus={parsed.dhatus} />;
    return <div className="commentary-text" style={{ whiteSpace: 'pre-wrap' }}>{hyphenateDevanagariText(String(content))}</div>;
}

function ParaCommentaryContent({ paragraphs, content }) {
    const navigate = useNavigate();
    const [openTeekas, setOpenTeekas] = useState({});

    const toggleTeeka = (idx) => {
        setOpenTeekas(prev => ({ ...prev, [idx]: !prev[idx] }));
    };

    const handleClick = (e) => {
        const anchor = e.target.closest('a');
        if (anchor) {
            const href = anchor.getAttribute('href');
            if (href && href.startsWith('#/')) {
                e.preventDefault();
                navigate(href.slice(1));
            }
        }
    };

    if (paragraphs && paragraphs.length > 0) {
        return (
            <div className="para-commentary-container" onClick={handleClick}>
                {paragraphs.map((p, idx) => {
                    const isTeekaOpen = !!openTeekas[idx];
                    const hasTeeka = p.teeka && p.teeka.trim();
                    const bhashyaText = p.bhashya || '';
                    return (
                        <div key={idx} className="para-block" style={{ marginBottom: '1.25rem' }}>
                            <div
                                className="para-bhashya-text commentary-para rte-output"
                                dangerouslySetInnerHTML={{ __html: hyphenateDevanagariHtml(resolveRichText(bhashyaText.replace(/\n/g, '<br />'))) }}
                            />
                            {hasTeeka && (
                                <div className="para-teeka-wrapper" style={{ marginTop: '0.4rem', marginLeft: '0.2rem' }}>
                                    <button
                                        type="button"
                                        className="para-teeka-toggle-btn"
                                        onClick={() => toggleTeeka(idx)}
                                        style={{
                                            background: 'none',
                                            border: 'none',
                                            padding: '4px 0',
                                            color: '#006699',
                                            fontWeight: '600',
                                            fontSize: '0.95rem',
                                            cursor: 'pointer',
                                            display: 'inline-flex',
                                            alignItems: 'center',
                                            gap: '6px'
                                        }}
                                    >
                                        <span style={{ fontSize: '0.75rem', color: '#006699' }}>{isTeekaOpen ? '▼' : '▶'}</span>
                                        <span>{p.teeka_type || 'आनन्दगिरिटीका'}</span>
                                    </button>
                                    {isTeekaOpen && (
                                        <div
                                            className="para-teeka-content rte-output"
                                            style={{
                                                marginTop: '0.35rem',
                                                padding: '0.75rem 1rem',
                                                background: 'var(--bg-secondary, #F9F8F3)',
                                                borderLeft: '3px solid #006699',
                                                borderRadius: '0 6px 6px 0',
                                                fontSize: '0.98rem',
                                                lineHeight: '1.7'
                                            }}
                                            dangerouslySetInnerHTML={{ __html: hyphenateDevanagariHtml(resolveRichText(p.teeka.replace(/\n/g, '<br />'))) }}
                                        />
                                    )}
                                </div>
                            )}
                        </div>
                    );
                })}
            </div>
        );
    }

    return <CommentaryContent content={content} />;
}


export default function VersePage() {
    const { chapterId, verseId } = useParams();
    const navigate = useNavigate();
    const {
        getChapter,
        getVersesByChapter,
        getCommentariesByVerse,
        updateVerse,
        updateCommentary,
        createCommentary,
    } = useDatabase();
    const loading = false;

    const [chapter, setChapter] = useState(null);
    const [verses, setVerses] = useState([]);
    const [currentVerseIndex, setCurrentVerseIndex] = useState(0);
    const [commentaries, setCommentaries] = useState([]);
    const [sidebarOpen, setSidebarOpen] = useState(false);
    const [shlokaExpanded, setShlokaExpanded] = useState(false);
    const [fontPx, setFontPx] = useState(() => {
        const saved = Number(localStorage.getItem('sanskritam-font-px'));
        return saved >= FONT_PX_MIN && saved <= FONT_PX_MAX ? saved : FONT_PX_DEFAULT;
    });
    const [activeTab, setActiveTab] = useState(0);
    const [showScrollTop, setShowScrollTop] = useState(false);
    const [openPanes, setOpenPanes] = useState({});
    const [activePane, setActivePane] = useState(null);
    const [showBulkImport, setShowBulkImport] = useState(false);
    const [indexMinimized, setIndexMinimized] = useState(false);
    const [editingShloka, setEditingShloka] = useState(false);
    const [shlokaDraft, setShlokaDraft] = useState('');
    const [savingShloka, setSavingShloka] = useState(false);
    const [editingAvatarnika, setEditingAvatarnika] = useState(false);
    const [avatarnikaDraft, setAvatarnikaDraft] = useState('');
    const [savingAvatarnika, setSavingAvatarnika] = useState(false);
    const [authModal, setAuthModal] = useState(null); // { onSuccess: fn } when open
    const [savedAt, setSavedAt] = useState(null);
    const verseCardRef = useRef(null);
    const avatarnikaRef = useRef(null);
    const commentaryContainerRef = useRef(null);
    const [hiddenPanes, setHiddenPanes] = useState(() => new Set());
    const [paneStickyTop, setPaneStickyTop] = useState(64);
    const [paneHeaderHeight, setPaneHeaderHeight] = useState(44);

    // Keep each commentary pane's header (and, while editing, the rich-text
    // toolbar right below it) pinned just below the sticky verse card —
    // whose own height/position shifts with header-collapse and the reading-
    // size control — so edit/save stays reachable on long content.
    useEffect(() => {
        const updateOffset = () => {
            if (verseCardRef.current) {
                setPaneStickyTop(verseCardRef.current.getBoundingClientRect().bottom);
            }
            const anyHeader = document.querySelector('.mm-pane-header');
            if (anyHeader) {
                setPaneHeaderHeight(anyHeader.getBoundingClientRect().height);
            }
        };
        updateOffset();
        window.addEventListener('scroll', updateOffset, { passive: true });
        window.addEventListener('resize', updateOffset);
        const ro = new ResizeObserver(updateOffset);
        if (verseCardRef.current) ro.observe(verseCardRef.current);
        return () => {
            window.removeEventListener('scroll', updateOffset);
            window.removeEventListener('resize', updateOffset);
            ro.disconnect();
        };
    }, [currentVerseIndex, fontPx]);

    const requireAuth = useCallback((onSuccess) => {
        if (isAuthed()) { onSuccess(); }
        else { setAuthModal({ onSuccess }); }
    }, []);

    // महाभारततात्पर्यनिर्णयः and मणिमञ्जरी under तत्त्वम् › हयास्यव्यासः use dedicated structured panes.
    const isMbtnHayasya = !!(chapter && MBTN_HAYASYA_TEXT_IDS.includes(chapter.text_id));
    const isManimanjariHayasya = !!(chapter && MANIMANJARI_HAYASYA_TEXT_IDS.includes(chapter.text_id));

    const isManimanjari = !!(chapter && (
        chapter.text_id === 3 ||
        isMbtnHayasya ||
        isManimanjariHayasya
    ));

    const activeManimanjariPanes = isMbtnHayasya
        ? MBTN_HAYASYA_PANES
        : isManimanjariHayasya
        ? MANIMANJARI_HAYASYA_PANES
        : DISPLAY_PANES;

    const isMahabharata = !!(chapter && (chapter.text_id === 4 || chapter.text_id === 5));

    const currentVerse = verses[currentVerseIndex];

    // Compute dynamic commentary/analysis panes for any verse (Maya, Prasthanatraya, Manimanjari, etc.)
    const versePanes = useMemo(() => {
        if (!currentVerse) return [];
        if (isManimanjari) return activeManimanjariPanes;

        const list = [];
        // Not needed for Dhatupatha roots — the conjugation panel below covers them.
        if (!currentVerse.dhatu_baseindex) {
            if (currentVerse.padaccheda) {
                list.push({ key: 'padaccheda', title: 'पदच्छेदः', field: 'padaccheda' });
            }
            if (currentVerse.anvaya) {
                list.push({ key: 'anvaya', title: 'अन्वयः', field: 'anvaya' });
            }
            if (currentVerse.meaning_sanskrit) {
                list.push({ key: 'meaning_sanskrit', title: 'अर्थः', field: 'meaning_sanskrit' });
            }
            if (currentVerse.meaning_english) {
                list.push({ key: 'meaning_english', title: 'English Meaning', field: 'meaning_english' });
            }
        }

        if (commentaries && commentaries.length > 0) {
            const paras = commentaries.paragraphs;
            if (paras && paras.length > 0) {
                paras.forEach((p, pIdx) => {
                    if (p.bhashya && p.bhashya.trim()) {
                        const bhashyaTitle = paras.length > 1 ? `शङ्कराचार्यभाष्यम् (${pIdx + 1})` : 'शङ्कराचार्यभाष्यम्';
                        list.push({
                            key: `bhashya_para_${pIdx}`,
                            title: bhashyaTitle,
                            paraText: p.bhashya,
                        });
                    }

                    if (p.teeka && p.teeka.trim()) {
                        const teekaTitle = paras.length > 1
                            ? `${p.teeka_type || 'आनन्दगिरिटीका'} (${pIdx + 1})`
                            : (p.teeka_type || 'आनन्दगिरिटीका');
                        list.push({
                            key: `teeka_para_${pIdx}`,
                            title: teekaTitle,
                            paraText: p.teeka,
                        });
                    }
                });

                commentaries.forEach((c, idx) => {
                    const title = c.commentary_type || c.author || `व्याख्यानम् ${idx + 1}`;
                    if (title.indexOf('शङ्कराचार्य') !== -1 || title.indexOf('आनन्दगिरि') !== -1 || title.indexOf('न्यायनिर्णय') !== -1) {
                        return;
                    }
                    const key = `comm_${c.id || idx}`;
                    list.push({
                        key,
                        title,
                        match: c.commentary_type || title,
                        commObj: c
                    });
                });
            } else {
                commentaries.forEach((c, idx) => {
                    const title = c.commentary_type || c.author || `व्याख्यानम् ${idx + 1}`;
                    const key = `comm_${c.id || idx}`;
                    list.push({
                        key,
                        title,
                        match: c.commentary_type || title,
                        commObj: c
                    });
                });
            }
        }
        return list;
    }, [currentVerse, commentaries, isManimanjari, activeManimanjariPanes]);

    const togglePane = useCallback((key) => {
        setOpenPanes(prev => ({ ...prev, [key]: prev[key] === false ? true : false }));
    }, []);

    const togglePaneVisibility = useCallback((key) => {
        setHiddenPanes(prev => {
            const next = new Set(prev);
            if (next.has(key)) next.delete(key); else next.add(key);
            return next;
        });
    }, []);

    const allPanesVisible = versePanes.length > 0 && versePanes.every(p => !hiddenPanes.has(p.key));

    const toggleAllPanesVisibility = useCallback(() => {
        setHiddenPanes(allPanesVisible ? new Set(versePanes.map(p => p.key)) : new Set());
    }, [allPanesVisible, versePanes]);

    const scrollToPane = useCallback((key) => {
        const el = document.getElementById(`mm-pane-${key}`);
        if (el) {
            const stickyBottom = verseCardRef.current
                ? verseCardRef.current.getBoundingClientRect().bottom
                : 160;
            const top = el.getBoundingClientRect().top + window.scrollY - stickyBottom - 12;
            window.scrollTo({ top, behavior: 'smooth' });
        }
        setOpenPanes(prev => ({ ...prev, [key]: true }));
        setActivePane(key);
    }, []);

    useEffect(() => {
        async function fetchData() {
            const chapterData = await getChapter(chapterId);
            setChapter(chapterData);

            const versesData = await getVersesByChapter(chapterId);
            setVerses(versesData);

            if (verseId) {
                const idx = versesData.findIndex(v => v.id === parseInt(verseId));
                if (idx !== -1) setCurrentVerseIndex(idx);
            }
        }
        fetchData();
    }, [chapterId, verseId, getChapter, getVersesByChapter]);

    const refreshCommentaries = useCallback(async () => {
        if (verses.length > 0 && verses[currentVerseIndex]) {
            const data = await getCommentariesByVerse(verses[currentVerseIndex].id);
            setCommentaries(data);
        }
    }, [currentVerseIndex, verses, getCommentariesByVerse]);

    useEffect(() => {
        refreshCommentaries();
    }, [refreshCommentaries]);

    const handleGhError = useCallback((e) => {
        if (e.message && (e.message.includes('GitHub not configured') || e.message.includes('GitHub'))) {
            alert('GitHub not configured. Click the ⚙ GitHub button in the top-right header to set up saving.');
        }
    }, []);

    // Build a save handler for a pane — persists via API (dev) or GitHub commit (static).
    const buildSaveHandler = useCallback((def, verse, comms) => {
        return async (newText) => {
            try {
                if (def.field) {
                    const updated = await updateVerse(verse.id, { [def.field]: newText });
                    setVerses(prev => prev.map((v, i) => i === currentVerseIndex ? { ...v, ...updated } : v));
                } else {
                    const existing = comms.find(c => matchesPaneType(c.commentary_type, def.match));
                    if (existing) {
                        // Migrate legacy commentary_type values (e.g. a pane whose display
                        // title was renamed after the data was created) to the current title.
                        // verse_id disambiguates commentary ids, which are only unique
                        // within a single verse's data — the same id exists across many
                        // verses, so omitting this would risk updating the wrong verse.
                        await updateCommentary(existing.id, { content: newText, commentary_type: def.title, verse_id: verse.id });
                    } else {
                        await createCommentary({
                            verse_id: verse.id,
                            commentary_type: def.title,
                            author: '',
                            content: newText,
                        });
                    }
                    await refreshCommentaries();
                }
                if (IS_STATIC) setSavedAt(Date.now());
            } catch (e) {
                handleGhError(e);
                throw e;
            }
        };
    }, [currentVerseIndex, updateVerse, updateCommentary, createCommentary, refreshCommentaries, handleGhError]);

    // Reset shloka edit mode on verse change
    useEffect(() => { setEditingShloka(false); setEditingAvatarnika(false); setShlokaExpanded(false); }, [currentVerseIndex]);

    // Reading-size control: apply to the document root while this page is open,
    // restore the default on unmount so other pages aren't affected.
    useEffect(() => {
        document.documentElement.style.fontSize = `${fontPx}px`;
        localStorage.setItem('sanskritam-font-px', String(fontPx));
        return () => { document.documentElement.style.fontSize = ''; };
    }, [fontPx]);

    const decreaseFontSize = () => setFontPx(v => Math.max(FONT_PX_MIN, v - FONT_PX_STEP));
    const increaseFontSize = () => setFontPx(v => Math.min(FONT_PX_MAX, v + FONT_PX_STEP));

    const saveShloka = async () => {
        if (!currentVerse) return;
        setSavingShloka(true);
        try {
            const updated = await updateVerse(currentVerse.id, { content_sanskrit: shlokaDraft });
            setVerses(prev => prev.map((v, i) => i === currentVerseIndex ? { ...v, ...updated } : v));
            setEditingShloka(false);
            if (IS_STATIC) setSavedAt(Date.now());
        } catch (e) {
            handleGhError(e);
            alert(e.message || 'Save failed');
        } finally {
            setSavingShloka(false);
        }
    };

    const saveAvatarnika = async () => {
        if (!currentVerse) return;
        setSavingAvatarnika(true);
        try {
            const updated = await updateVerse(currentVerse.id, { avatarnika: avatarnikaDraft });
            setVerses(prev => prev.map((v, i) => i === currentVerseIndex ? { ...v, ...updated } : v));
            setEditingAvatarnika(false);
            if (IS_STATIC) setSavedAt(Date.now());
        } catch (e) {
            handleGhError(e);
            alert(e.message || 'Save failed');
        } finally {
            setSavingAvatarnika(false);
        }
    };

    // All Manimanjari panes open by default on every verse change.
    useEffect(() => {
        if (!isManimanjari) return;
        const next = {};
        activeManimanjariPanes.forEach(def => { next[def.key] = true; });
        setOpenPanes(next);
    }, [isManimanjari, activeManimanjariPanes, currentVerseIndex]);

    // Scroll to top visibility
    useEffect(() => {
        const handleScroll = () => {
            setShowScrollTop(window.scrollY > 300);
        };
        window.addEventListener('scroll', handleScroll);
        return () => window.removeEventListener('scroll', handleScroll);
    }, []);

    const goToPrevVerse = useCallback(() => {
        if (currentVerseIndex > 0) {
            const newIdx = currentVerseIndex - 1;
            setCurrentVerseIndex(newIdx);
            navigate(`/chapter/${chapterId}/verse/${verses[newIdx].id}`);
            window.scrollTo({ top: 0, behavior: 'smooth' });
        }
    }, [currentVerseIndex, chapterId, verses, navigate]);

    const goToNextVerse = useCallback(() => {
        if (currentVerseIndex < verses.length - 1) {
            const newIdx = currentVerseIndex + 1;
            setCurrentVerseIndex(newIdx);
            navigate(`/chapter/${chapterId}/verse/${verses[newIdx].id}`);
            window.scrollTo({ top: 0, behavior: 'smooth' });
        }
    }, [currentVerseIndex, verses, chapterId, navigate]);

    const scrollToTop = () => {
        window.scrollTo({ top: 0, behavior: 'smooth' });
    };

    // Export the current verse (avatarnika + shloka + commentary) as a Word-openable
    // .doc file. Word's legacy HTML engine is unreliable with stylesheet class selectors,
    // !important and universal selectors, so styling is applied as inline style attributes
    // directly on the cloned elements — inline style="" is what Word's own HTML export uses
    // and is by far the most consistently honored mechanism there.
    const downloadAsWord = async () => {
        if (!currentVerse) return;

        // Pull the on-screen content (so grammar tables etc. match what's rendered) into a
        // scratch clone first, purely to harvest each section's heading text + content HTML.
        const scratch = document.createElement('div');
        if (verseCardRef.current) scratch.appendChild(verseCardRef.current.cloneNode(true));
        if (commentaryContainerRef.current) scratch.appendChild(commentaryContainerRef.current.cloneNode(true));

        // .mm-pane-header is itself a <button> (for collapse/toggle + accessibility) — unwrap
        // it into a plain <div> BEFORE stripping buttons below, or its heading text goes with it.
        scratch.querySelectorAll('.mm-pane-header').forEach(btn => {
            const div = document.createElement('div');
            div.className = btn.className;
            while (btn.firstChild) div.appendChild(btn.firstChild);
            btn.replaceWith(div);
        });
        scratch.querySelectorAll(
            'button, input, textarea, .mm-edit-btn, .mm-index, .mm-bulk-btn, .bulk-overlay, .auth-overlay, .mm-pane-chevron, .verse-badge-sticky'
        ).forEach(el => el.remove());

        // Build one continuous table: an orange heading row + a white content row per
        // section (अवतरणिका, the shloka itself, then every commentary pane in page order)
        // — a single unbroken bordered grid, not separate floating boxes.
        const sections = [];
        if (currentVerse.avatarnika) {
            sections.push({ heading: 'अवतरणिका', text: currentVerse.avatarnika });
        }
        const shlokaTextEl = scratch.querySelector('.verse-text-sticky');
        const mulamLabel = [chapter?.text_name, 'मूलम्'].filter(Boolean).join('-')
            + (currentVerse.verse_number ? ` ${currentVerse.verse_number}` : '');
        sections.push({ heading: mulamLabel || 'मूलम्', html: shlokaTextEl ? shlokaTextEl.innerHTML : '' });
        scratch.querySelectorAll('.mm-pane, .commentary-block').forEach(pane => {
            const headerEl = pane.querySelector('.mm-pane-header, .commentary-block-header');
            const contentEl = pane.querySelector('.mm-pane-content, .commentary-block-content');
            if (!headerEl) return;
            sections.push({
                heading: headerEl.textContent.replace(/॥/g, '').trim(),
                html: contentEl ? contentEl.innerHTML : '',
            });
        });

        // No per-cell borders — Word's HTML→doc importer renders each cell's own border
        // independently even with border-collapse:collapse, which is what produced the
        // hairline white gap slicing through the orange bar. A single border on the outer
        // <table> plus solid background colours does the visual separation instead.
        const table = document.createElement('table');
        sections.forEach(sec => {
            const headCell = table.insertRow().insertCell();
            headCell.textContent = sec.heading;
            Object.assign(headCell.style, {
                background: '#F8BF59', color: '#702d2d', fontWeight: '600',
                textAlign: 'center', padding: '10px 14px', border: 'none',
            });

            const bodyCell = table.insertRow().insertCell();
            if (sec.html !== undefined) bodyCell.innerHTML = sec.html || '&nbsp;';
            else bodyCell.textContent = sec.text || '';
            Object.assign(bodyCell.style, {
                background: '#ffffff', color: '#1a1208', lineHeight: '1.9',
                padding: '14px 16px', border: 'none',
            });
        });
        // cellspacing/cellpadding attributes (not just CSS) are required — Word's HTML→doc
        // importer often ignores CSS spacing/border properties on their own. mso-border-*
        // (set via setProperty since it's a non-standard property camelCase assignment
        // silently ignores) explicitly tells Word not to draw its own default gridlines
        // between rows.
        Object.assign(table.style, { width: '100%', borderCollapse: 'collapse', borderSpacing: '0' });
        table.style.setProperty('mso-border-insideh', 'none');
        table.style.setProperty('mso-border-insidev', 'none');
        table.setAttribute('width', '100%');
        table.setAttribute('cellspacing', '0');
        table.setAttribute('cellpadding', '0');
        table.setAttribute('border', '0');

        // Both the sections-table's own border and a wrapping <div>'s border were dropped
        // or rendered lopsided by Word — its collapsed-border handling is unreliable for
        // anything but the simplest table shape. So: nest the sections table inside a
        // single-cell (1 row × 1 col) outer table instead. Word's legacy border/bordercolor
        // attributes are far more dependable on a trivial 1×1 table than on a multi-row one.
        const outerTable = document.createElement('table');
        const outerCell = outerTable.insertRow().insertCell();
        outerCell.style.border = 'none';
        outerCell.style.padding = '0';
        outerCell.appendChild(table);
        Object.assign(outerTable.style, { width: '100%', borderCollapse: 'collapse', borderSpacing: '0' });
        outerTable.setAttribute('width', '100%');
        outerTable.setAttribute('cellspacing', '0');
        outerTable.setAttribute('cellpadding', '0');
        outerTable.setAttribute('border', '2');
        outerTable.setAttribute('bordercolor', '#d9bb94');

        const wrapper = document.createElement('div');
        wrapper.appendChild(outerTable);

        // Force every NESTED table (the grammar/dhatu tables inside a content cell) to stay
        // within the page. Word's HTML→doc importer mostly ignores CSS table-layout/width
        // alone — it needs old-school <col width="%"> hints (plus the width HTML attribute)
        // to actually respect column widths; without that it auto-sizes to fit content and
        // bleeds past the margin. Scoped to nested tables only — the outer table above
        // already has its own explicit orange/white cell styling that this must not touch.
        const nestedTables = Array.from(table.querySelectorAll('table'));
        nestedTables.forEach(t => {
            const headRow = t.querySelector('tr');
            if (headRow) {
                const cells = Array.from(headRow.children);
                const explicitWidths = cells.map(c => c.style.width);
                const widths = explicitWidths.every(w => w && w.trim())
                    ? explicitWidths
                    : cells.map(() => `${(100 / cells.length).toFixed(2)}%`);
                t.querySelectorAll('colgroup').forEach(cg => cg.remove());
                const colgroup = document.createElement('colgroup');
                widths.forEach(w => {
                    const col = document.createElement('col');
                    col.setAttribute('width', w);
                    colgroup.appendChild(col);
                });
                t.insertBefore(colgroup, t.firstChild);
            }
            t.setAttribute('width', '100%');
            t.setAttribute('cellspacing', '0');
            t.style.tableLayout = 'fixed';
            t.style.width = '100%';
            t.style.maxWidth = '100%';
            t.style.borderCollapse = 'collapse';
        });
        nestedTables.forEach(t => {
            t.querySelectorAll('td, th').forEach(c => {
                c.removeAttribute('width');
                c.style.width = '';
                c.style.maxWidth = '0'; // combined with table-layout:fixed, forces the cell to respect its column's share rather than growing to fit content
                c.style.whiteSpace = 'normal';
                // Long compound Sanskrit words have no spaces, so overflow-wrap (which only
                // breaks when there's no other option) can still fail to find a break point
                // Word recognizes — break-all/anywhere force a break regardless of script.
                c.style.wordBreak = 'break-all';
                c.style.overflowWrap = 'anywhere';
                c.style.overflow = 'hidden'; // hard safety net: never let one cell push the table wider
                c.style.border = '1px solid #ccc';
                c.style.padding = '6px 10px';
            });
        });

        let fontFaceCss = '';
        try {
            const res = await fetch('/fonts/AdishilaN.woff2');
            const buf = await res.arrayBuffer();
            let binary = '';
            new Uint8Array(buf).forEach(b => { binary += String.fromCharCode(b); });
            fontFaceCss = `@font-face { font-family: 'Adishila'; src: url(data:font/woff2;base64,${btoa(binary)}) format('woff2'); }`;
        } catch {
            fontFaceCss = '';
        }

        const html = `<!DOCTYPE html>
<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word" xmlns="http://www.w3.org/TR/REC-html40">
<head>
<meta charset="UTF-8" />
<title>${currentVerse.verse_number || ''}</title>
<style>
  @page { size: 21cm 29.7cm; margin: 2cm; }
  ${fontFaceCss}
  body { background: #ffffff; color: #1a1208; font-family: 'Adishila', 'Noto Sans Devanagari', 'Tiro Devanagari Sanskrit', serif; font-size: 14pt; line-height: 1.7; }
</style>
</head>
<body>
${wrapper.innerHTML}
</body>
</html>`;

        // The on-screen DOM carries invisible soft hyphens (see utils/devanagariHyphenate.js);
        // Word shows them as real "-" marks, so they must not reach the exported file.
        const blob = new Blob(['﻿', stripSoftHyphens(html)], { type: 'application/msword' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `verse-${currentVerse.verse_number || currentVerse.id}.doc`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
    };

    // Copying from the page must give the real text, not the soft-hyphenated render text.
    useEffect(() => installSoftHyphenCopyFix(), []);

    // Keyboard navigation — ignored while typing (textarea/input/contentEditable),
    // so moving the cursor with arrow keys while editing doesn't jump verses.
    useEffect(() => {
        const handleKeyDown = (e) => {
            const tag = e.target.tagName;
            const isEditing = tag === 'INPUT' || tag === 'TEXTAREA' || e.target.isContentEditable;
            if (isEditing) return;
            if (e.key === 'ArrowLeft') goToPrevVerse();
            if (e.key === 'ArrowRight') goToNextVerse();
        };
        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, [goToPrevVerse, goToNextVerse]);

    if (loading || !chapter) {
        return (
            <div className="page-wrapper">
                <Header />
                <main className="main-content">
                    <div className="loading-container">
                        <div className="spinner"></div>
                        <p>Loading...</p>
                    </div>
                </main>
                <Footer />
            </div>
        );
    }

    return (
        <div className="verse-page-wrapper">
            <Header />

            <main className={`verse-main-content${indexMinimized ? ' verse-main-content-full' : ''}`} id="mainsection">
                {/* Avatarnika (introduction shown before the shloka) - scrolls normally, not sticky */}
                {currentVerse && !isMahabharata && (
                    <div className="avatarnika-wrapper" ref={avatarnikaRef}>
                        {editingAvatarnika ? (
                            <div className="shloka-edit-wrap avatarnika-edit-wrap">
                                <SmartEditor rawValue={avatarnikaDraft} onDraftChange={setAvatarnikaDraft} />
                                <div className="shloka-edit-actions">
                                    <button className="mm-editor-save" onClick={saveAvatarnika} disabled={savingAvatarnika}>
                                        {savingAvatarnika ? 'Saving…' : 'Save'}
                                    </button>
                                    <button className="mm-editor-cancel" onClick={() => setEditingAvatarnika(false)}>Cancel</button>
                                </div>
                            </div>
                        ) : currentVerse.avatarnika ? (
                            <div className="avatarnika-block">
                                <span className="avatarnika-label">अवतरणिका —</span>{' '}
                                {HTML_TAG_RE.test(currentVerse.avatarnika) ? (
                                    <span
                                        className="rte-output"
                                        dangerouslySetInnerHTML={{ __html: resolveRichText(currentVerse.avatarnika) }}
                                    />
                                ) : currentVerse.avatarnika}
                                <button
                                    className="shloka-edit-btn"
                                    title="Edit अवतरणिका"
                                    onClick={() => requireAuth(() => { setAvatarnikaDraft(currentVerse.avatarnika || ''); setEditingAvatarnika(true); })}
                                >✎</button>
                            </div>
                        ) : (
                            <button
                                className="avatarnika-add-btn"
                                title="Add अवतरणिका"
                                onClick={() => requireAuth(() => { setAvatarnikaDraft(''); setEditingAvatarnika(true); })}
                            >+ अवतरणिका</button>
                        )}
                    </div>
                )}

                {/* Sticky Verse Card - stays at top on scroll */}
                <div className="sticky-verse-container" ref={verseCardRef}>
                    {currentVerse && (
                        <div className="verse-sticky-card">
                            <div className="verse-card-toprow">
                                <Link to={`/text/${chapter.text_id}`} className="verse-card-back-btn" title="सर्वे अध्यायाः">
                                    ←
                                </Link>
                                <div className="verse-card-toprow-actions">
                                    <div className="font-size-control" title="लेखाकारमानम्">
                                        <button
                                            className="verse-card-icon-btn font-size-btn"
                                            onClick={decreaseFontSize}
                                            disabled={fontPx <= FONT_PX_MIN}
                                            aria-label="Decrease font size"
                                        >A−</button>
                                        <button
                                            className="verse-card-icon-btn font-size-btn"
                                            onClick={increaseFontSize}
                                            disabled={fontPx >= FONT_PX_MAX}
                                            aria-label="Increase font size"
                                        >A+</button>
                                    </div>
                                    {!editingShloka && (
                                        <button
                                            className="verse-card-icon-btn"
                                            title="Edit shloka text"
                                            onClick={() => requireAuth(() => { setShlokaDraft(currentVerse.content_sanskrit || ''); setEditingShloka(true); })}
                                        >✎</button>
                                    )}
                                    <button className="verse-card-icon-btn" onClick={downloadAsWord} title="Download as Word document">⬇</button>
                                    <button className="verse-card-icon-btn" onClick={() => setSidebarOpen(true)} title="श्लोक सूची">≡</button>
                                </div>
                            </div>

                            {/* Main Verse Text, with prev/next navigation flanking it */}
                            {editingShloka ? (
                                <div className="shloka-edit-wrap">
                                    <textarea
                                        className="shloka-edit-textarea"
                                        value={shlokaDraft}
                                        onChange={e => setShlokaDraft(e.target.value)}
                                        rows={4}
                                    />
                                    <div className="shloka-edit-actions">
                                        <button className="mm-editor-save" onClick={saveShloka} disabled={savingShloka}>
                                            {savingShloka ? 'Saving…' : 'Save'}
                                        </button>
                                        <button className="mm-editor-cancel" onClick={() => setEditingShloka(false)}>Cancel</button>
                                    </div>
                                </div>
                            ) : (
                                <div className="verse-nav-row">
                                    <button
                                        className="verse-nav-arrow"
                                        onClick={goToPrevVerse}
                                        disabled={currentVerseIndex === 0}
                                        aria-label="पूर्वश्लोकः"
                                    >‹</button>
                                    <div className="verse-text-cols">
                                        <div className="verse-badge-sticky">
                                            {currentVerse.verse_number}
                                        </div>
                                        <div className="verse-text-sticky">
                                            {(() => {
                                                const padas = currentVerse.content_sanskrit.split(/\s*।\s*/).filter(Boolean);
                                                const isLong = padas.length > 2;
                                                const collapsed = isLong && !shlokaExpanded;
                                                const visible = collapsed ? padas.slice(0, 2) : padas;
                                                return (
                                                    <>
                                                        {visible.map((pada, i) => (
                                                            <div key={i}>
                                                                {pada}{(collapsed || i < visible.length - 1) ? '।' : ''}
                                                            </div>
                                                        ))}
                                                        {isLong && (
                                                            <button
                                                                type="button"
                                                                className="verse-text-expand-btn"
                                                                onClick={() => setShlokaExpanded(v => !v)}
                                                            >
                                                                {shlokaExpanded ? '▲ संक्षिप्तम्' : '▼ पूर्णं पश्यतु'}
                                                            </button>
                                                        )}
                                                    </>
                                                );
                                            })()}
                                        </div>
                                    </div>
                                    <button
                                        className="verse-nav-arrow"
                                        onClick={goToNextVerse}
                                        disabled={currentVerseIndex >= verses.length - 1}
                                        aria-label="अग्रिमश्लोकः"
                                    >›</button>
                                </div>
                            )}
                        </div>
                    )}

                    {currentVerse?.dhatu_baseindex && (
                        <div className="container">
                            <DhatuConjugationPanel key={currentVerse.id} verse={currentVerse} />
                        </div>
                    )}

                    {currentVerse?.shabda_forms && (
                        <div className="container">
                            <ShabdaFormsPanel verse={currentVerse} />
                        </div>
                    )}
                </div>

                {/* Commentary Section */}
                <div
                    className="commentary-container"
                    ref={commentaryContainerRef}
                    style={{ '--pane-sticky-top': `${paneStickyTop}px`, '--pane-header-height': `${paneHeaderHeight}px` }}
                >
                    {!isMahabharata && versePanes.length > 0 ? (
                        /* Standard collapsible panes + right index for all verses */
                        <div className="mm-layout">
                            <div className="mm-panes">
                                {IS_STATIC && savedAt && (Date.now() - savedAt < 30000) && (
                                    <div style={{ margin: '0.4rem 0', padding: '0.5rem 0.8rem', background: '#F0FFF4', border: '1px solid #68D391', borderRadius: '6px', fontSize: '0.987rem', color: '#276749' }}>
                                        ✓ Saved to GitHub! Refresh the page to see latest data.
                                    </div>
                                )}
                                {versePanes.map(def => {
                                    if (hiddenPanes.has(def.key)) return null;
                                    const data = resolvePaneData(def, currentVerse, commentaries);
                                    const rawText = data ? data.value : '';
                                    return (
                                        <CollapsiblePane
                                            key={def.key}
                                            id={`mm-pane-${def.key}`}
                                            title={def.title}
                                            isOpen={openPanes[def.key] !== false}
                                            onToggle={() => togglePane(def.key)}
                                            hasData={!!data}
                                            rawText={rawText}
                                            onSave={buildSaveHandler(def, currentVerse, commentaries)}
                                            onEditRequested={requireAuth}
                                        >
                                            {data && data.kind === 'commentary' && (
                                                (matchesPaneType(def.match, 'शङ्कराचार्य') || matchesPaneType(def.match, 'भाष्य')) && commentaries?.paragraphs?.length > 0
                                                    ? <ParaCommentaryContent paragraphs={commentaries.paragraphs} content={data.value} />
                                                    : <CommentaryContent content={data.value} />
                                            )}
                                            {data && data.kind === 'text' && (
                                                <CommentaryContent content={data.value} />
                                            )}
                                        </CollapsiblePane>
                                    );
                                })}
                            </div>
                            {/* Right-side sticky index */}
                            <nav className={`mm-index${indexMinimized ? ' mm-index-collapsed' : ''}`} aria-label="Pane index">
                                <div className="mm-index-heading">
                                    {!indexMinimized && <span className="mm-index-title">अनुक्रमणिका</span>}
                                    <button
                                        className="mm-index-toggle"
                                        onClick={() => setIndexMinimized(v => !v)}
                                        title={indexMinimized ? 'Expand index' : 'Collapse index'}
                                    >{indexMinimized ? '»' : '«'}</button>
                                </div>
                                {!indexMinimized && (
                                    <>
                                    <label className="mm-index-item mm-index-all-row">
                                        <input
                                            type="checkbox"
                                            checked={allPanesVisible}
                                            onChange={toggleAllPanesVisibility}
                                        />
                                        <span className="mm-index-all-label">सर्वाणि</span>
                                    </label>
                                    <ul className="mm-index-list">
                                        {versePanes.map(def => (
                                            <li key={def.key} className="mm-index-item">
                                                <input
                                                    type="checkbox"
                                                    className="mm-index-checkbox"
                                                    checked={!hiddenPanes.has(def.key)}
                                                    onChange={() => togglePaneVisibility(def.key)}
                                                    aria-label={`${def.title} दर्शयतु`}
                                                />
                                                <button
                                                    className={`mm-index-btn${activePane === def.key ? ' active' : ''}${hiddenPanes.has(def.key) ? ' mm-index-btn-hidden' : ''}`}
                                                    onClick={() => {
                                                        if (hiddenPanes.has(def.key)) {
                                                            setHiddenPanes(prev => { const n = new Set(prev); n.delete(def.key); return n; });
                                                        }
                                                        scrollToPane(def.key);
                                                    }}
                                                >
                                                    {def.title}
                                                </button>
                                            </li>
                                        ))}
                                    </ul>
                                    {isManimanjari && (
                                        <button className="mm-bulk-btn mm-index-bulk-btn" onClick={() => requireAuth(() => setShowBulkImport(true))}>
                                            📋 Bulk Import
                                        </button>
                                    )}
                                    </>
                                )}
                            </nav>
                        </div>
                    ) : null}
                </div>

                {/* Scroll to Top Button */}
                {showScrollTop && (
                    <button className="scroll-top-btn" onClick={scrollToTop}>
                        ↑
                    </button>
                )}
            </main>

            {/* Verse Selector Sidebar */}
            {authModal && (
                <AuthModal
                    onSuccess={authModal.onSuccess}
                    onClose={() => setAuthModal(null)}
                />
            )}
            {showBulkImport && currentVerse && (
                <BulkImportModal
                    verse={currentVerse}
                    commentaries={commentaries}
                    onClose={() => setShowBulkImport(false)}
                    onSaved={async () => {
                        // Don't close — BulkImportModal shows success + Close button
                        const versesData = await getVersesByChapter(chapterId);
                        setVerses(versesData);
                        await refreshCommentaries();
                    }}
                />
            )}

            {sidebarOpen && (
                <>
                    <div className="sidebar-overlay" onClick={() => setSidebarOpen(false)}></div>
                    <div className="verse-selector-sidebar">
                        <div className="sidebar-header">
                            <h3>॥ श्लोक सूची ॥</h3>
                            <button className="sidebar-close" onClick={() => setSidebarOpen(false)}>✕</button>
                        </div>
                        <div className="sidebar-content">
                            <div className="verse-grid-sidebar">
                                {verses.map((v, idx) => (
                                    <button
                                        key={v.id}
                                        className={`verse-grid-btn ${idx === currentVerseIndex ? 'active' : ''}`}
                                        onClick={() => {
                                            setCurrentVerseIndex(idx);
                                            navigate(`/chapter/${chapterId}/verse/${v.id}`);
                                            setSidebarOpen(false);
                                            window.scrollTo({ top: 0, behavior: 'smooth' });
                                        }}
                                    >
                                        {v.verse_number}
                                    </button>
                                ))}
                            </div>
                        </div>
                    </div>
                </>
            )}
        </div>
    );
}
