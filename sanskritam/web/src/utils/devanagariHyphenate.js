// Browsers ship no hyphenation dictionary for Devanagari, so a long Sanskrit
// compound with no internal spaces can leave a justified line with nowhere
// to break — forcing either one huge word-gap, or (with text-justify:
// inter-character) stretching apart the compound's own letters, which looks
// broken. Devanagari text segments cleanly into "aksharas" (orthographic
// syllables — a run of conjunct consonants joined by virama, ending in a
// vowel) by pure Unicode rules, with no dictionary needed, so each akshara
// boundary becomes a soft-hyphen candidate break point. The browser only
// renders a hyphen at the one spot (if any) where a line actually needs to
// wrap there — everywhere else the soft hyphen stays invisible.

const DEVA_CONSONANT = '[\\u0915-\\u0939\\u0958-\\u095F]';
const DEVA_INDEP_VOWEL = '[\\u0904-\\u0914]';
const DEVA_MATRA = '[\\u093E-\\u094C\\u0955-\\u0957\\u0962\\u0963]';
const DEVA_MODIFIER = '[\\u0901-\\u0903\\u093C\\u093D]';
const DEVA_VIRAMA = '\\u094D';

const AKSHARA_RE = new RegExp(
    `(?:${DEVA_CONSONANT}${DEVA_VIRAMA})*(?:${DEVA_CONSONANT}|${DEVA_INDEP_VOWEL})${DEVA_MATRA}?${DEVA_MODIFIER}*`,
    'g'
);

// A run of Devanagari letters only — excludes danda (।॥), digits, and other
// punctuation, so those are never swallowed into a "word" and lost.
const DEVA_WORD_RE = /[ऀ-ह़-्ॕ-ॣ]+/g;

// Below this many codepoints a word already fits comfortably on most lines;
// hyphenating it would just add noise for no benefit.
const MIN_HYPHENATE_LENGTH = 10;

const SOFT_HYPHEN = '­';

function hyphenateWord(word) {
    if (word.length < MIN_HYPHENATE_LENGTH) return word;
    const aksharas = word.match(AKSHARA_RE);
    if (!aksharas || aksharas.length < 2) return word;
    return aksharas.join(SOFT_HYPHEN);
}

export function hyphenateDevanagariText(text) {
    return text.replace(DEVA_WORD_RE, hyphenateWord);
}

// Same, but safe to run over an HTML string: tags are matched and passed
// through untouched, so only the actual visible text between them is
// hyphenated — never a tag name or attribute.
export function hyphenateDevanagariHtml(html) {
    return html.replace(/(<[^>]+>)|([^<]+)/g, (_m, tag, plain) =>
        tag ? tag : hyphenateDevanagariText(plain)
    );
}
