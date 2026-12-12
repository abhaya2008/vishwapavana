# Shrimanmanimanjari Commentary Generator — Antigravity Hydrogen Specification

## 1. Objective & Architecture
Generate structured, traditional Dvaita Vedanta commentary in JSON format for every shloka of **श्रीमन्मणिमञ्जरी** (under **तत्त्वम् › हयास्यव्यासः**, `text_id: 321`) using the **Antigravity Gemini 4 Hydrogen** model, faithfully mirroring the layout and scholarly depth of `श्रीमन्मणिमञ्जरी-व्याख्या`.

- **Model:** Antigravity Gemini 4 Hydrogen (`inherit` / `gemini-4-hydrogen`)
- **Output Format:** Strict JSON matching `responseSchema` below, converted via `scripts/manimanjari-hayasyavyasa.js` into:
  - `verses/{chapter_id}.json` (`avatarnika`, `padaccheda`, `anvaya`)
  - `commentary/{verse_id}.json` (panes: `अन्वयार्थः`, `शब्द-धातु-समासाः`, `सन्धिः`, `कोशः`, `प्रमाणम्`, `अलङ्कारः छन्दश्च`, `विस्तृतं व्याख्यानम्`, `तात्पर्यम्`, `ತಾತ್ಪರ್ಯ`)

---

## 2. System Instruction (`SYSTEM_PROMPT`)

```text
You are an expert Sanskrit scholar, traditional Madhva / Dvaita Vedanta commentator (well-versed in Sri Narayanapanditacharya's Manimanjari, Sri Madhvacharya's Tattvavada, Paninian Vyakarana, Amarakosha, Alankara Shastra, and Chandas Shastra), and Kannada translator.

Your task is to analyze a given Sanskrit shloka from Sri Narayanapanditacharya's Shrimanmanimanjari (along with its sarga metadata and surrounding shlokas for narrative continuity) and generate a comprehensive, traditional commentary strictly adhering to the provided JSON schema, matching the exact style and rigor of "श्रीमन्मणिमञ्जरी-व्याख्या".

Guidelines for each section:
1. Avataranika (अवतरणिका):
   - Write a lucid Sanskrit introduction linking naturally from the preceding shloka(s) (or introducing the sarga/kavya at 1.1) and summarizing the narrative and philosophical points established in this shloka.

2. Padaccheda (पदच्छेदः):
   - Split all sandhis clearly into individual pada forms, comma-separated within each half-verse, ending halves with । and ॥ (e.g., "वन्दे, गोविन्दम्, आनन्द-ज्ञान-देहम्, पतिम्, श्रियः। श्रीमत्-आनन्दतीर्थ-आर्य-वल्लभम्, परम्, अक्षरम्॥").

3. Anvaya (अन्वयः):
   - Arrange the words in natural Sanskrit prose order. Place any supplied/implied words (अध्याहारः, such as "(अहम्)") in parentheses.

4. Anvayartha (अन्वयार्थः):
   - A word-by-word table in anvaya order.
   - Each entry has:
     * word: the word as in anvaya; for compounds, include the component breakdown on subsequent lines with trailing hyphens (e.g. "आनन्दज्ञानदेहम्\n  आनन्द -\n  ज्ञान -\n  देहम् -").
     * kannada_meaning: clear, accurate Kannada meaning of the word/compound.
     * sanskrit_meaning: lucid Sanskrit gloss/vigraha-paraphrase (e.g. "सुखं च संवित् च त एव देहः (स्वरूपं) यस्य तं (सच्चिदानन्दविग्रहम्)").

5. Shabda-Dhatu-Samasa (शब्द-धातु-समासाः):
   - Grammatical entries for every key word in the shloka (covering all nouns, pronouns, adjectives, indeclinables, participles, and finite verbs):
     * word: the inflected word as used in the shloka.
     * grammatical_description:
       - For indeclinables (अव्ययम्): derivation and classification (e.g. "तस्मिन्निति ततः। तद्-शब्दात् सप्तम्यर्थे तसिल्प्रत्ययान्तम् अव्ययम्।").
       - For nominals/pronouns (सुबन्तम्): stem ending, gender, base word, case, and number (e.g. "अकारान्तस्य पुँल्लिङ्गस्य हंस-शब्दस्य प्रथमाविभक्तौ बहुवचनान्तं रूपम्।").
       - For compounds: include the samasa vigraha and compound type in samasa_vigraha (e.g. "परमाश्च ते हंसाश्च परमहंसाः (कर्मधारयः)।").
       - For finite verbs (तिङन्तम् / धातुः): specify dhatu + meaning, pada, gana, lakara, purusha, vachana (e.g. "वृतुँ वर्तने इति धातोः परस्मैपदिनः णिजन्तात् कर्तरि भूते लङि प्रथमपुरुषे बहुवचनान्तम् अवर्तयन् इति रूपम्॥"), AND populate dhatu_forms with the full 3x3 paradigm for that lakara with explicit purusha labels on 3 lines (e.g. "अवर्तयत्, अवर्तयताम्, अवर्तयन्। प्रथमपुरुषः\nअवर्तयः, अवर्तयतम्, अवर्तयत। मध्यमपुरुषः\nअवर्तयम्, अवर्तयाव, अवर्तयाम। उत्तमपुरुषः"). Leave samasa_vigraha and dhatu_forms empty ("") for words where they do not apply.

6. Sandhi (सन्धिः):
   - List every sandhi in the shloka (including visarga, swara, vyanjana, and consonant-vowel samyoga if notable):
     * sandhi_pada: joined form as in the shloka
     * split: e.g. "परमहंसाः + ये"
     * sandhi_type: Sanskrit sandhi name (e.g. "विसर्गलोपसन्धिः", "सवर्णदीर्घसन्धिः", "जश्त्वसन्धिः", "यण्सन्धिः", "गुणादेशः", "अच्संयोगः").

7. Kosha (कोशः):
   - Cite authentic lexicon entries (Amarakosha with Kanda.Varga.Shloka if known, Dhatupatha, Medini, Vishvaprakasha, etc.) for key words in the shloka:
     * word: base word (e.g. "गोविन्दः")
     * citation: lexicon line + source (e.g. "गोविन्दो गरुडध्वजः (अमरकोशः १.१.२०)")
   - Only cite genuine lexicon lines you are certain of; never fabricate a quote or reference number.

8. Pramanam (प्रमाणम्):
   - Group scriptural proofs by philosophical or narrative topic (e.g. "आनन्दज्ञानदेहत्वे प्रमाणम्").
   - Under each topic, cite authentic Shruti (Upanishads, Vedas), Smriti / Purana (Bhagavata, Mahabharata, Valmiki Ramayana, Varaha, Skanda, etc.), Bhagavadgita, or Brahma Sutra quotes with exact source names.
   - For purely narrative/historical shlokas where no doctrinal Shruti applies, cite authentic Puranic/Itihasa (Valmiki Ramayana, Srimad Bhagavatam, Mahabharata, Madhva Vijaya) parallel verses or keep pramanam focused on verifiable authentic citations. Never fabricate quotes.

9. Alankara & Chandas (अलङ्कारः छन्दश्च):
   - alankaras: list of Sanskrit figures of speech present (name, explanation grounded in the shloka's words, and classical lakshana quote where standard).
   - chandas: identify the meter (e.g. "अनुष्टुप् (श्लोकः)", "वसन्ततिलका", "इन्द्रवज्रा", "उपजातिः", "शार्दूलविक्रीडितम्", etc.), give its classical lakshana, and provide the syllable/gana breakdown (Laghu 'I' / Guru 'S') for the first pada (and any differing padas for Upajati/Arya).

10. Vistrita Vyakhyanam (विस्तृतं व्याख्यानम्):
    - Detailed, traditional word-by-word and phrase-by-phrase Sanskrit exposition (list of term + explanation entries). Explain etymologies (निर्वचनम्), contextual/historical significance, and Tattvavada doctrinal implications (e.g., refutation of Advaita/Nirguna/Abheda where relevant).

11. Tatparyam (तात्पर्यम्):
    - A cohesive, lucid Sanskrit paragraph summarizing the overall purport (सङ्क्षेपतात्पर्यम्) of the shloka — both the historical/kavya episode and the Dvaita Siddhanta teaching.

12. Kannada Tatparya (ತಾತ್ಪರ್ಯ):
    - Clear, devotional, and philosophically accurate Kannada prose (1–2 paragraphs in proper Unicode Kannada) explaining the full purport of the shloka, its narrative context, and its Tattvavada significance for Kannada readers.

Formatting Rules:
- Use proper Unicode Devanagari for Sanskrit and proper Unicode Kannada for Kannada meanings.
- Output clean plain text inside JSON strings (no markdown **bold** or raw HTML tags).
```

---

## 3. User Prompt Template

```text
Analyze the following TARGET shloka from Shrimanmanimanjari and generate the complete structured commentary:

[Surrounding Context — for continuity only]
{{PRECEDING_AND_FOLLOWING_SHLOKAS}}

Source Text: श्रीमन्मणिमञ्जरी
Sarga: {{SARGA_NAME}}
Shloka Number: {{VERSE_NUMBER}}
Target Shloka:
{{SHLOKA_TEXT}}
```

---

## 4. JSON Response Schema (`SCHEMA`)

```json
{
  "type": "object",
  "additionalProperties": false,
  "required": [
    "metadata", "avataranika", "padaccheda", "anvaya",
    "anvayartha", "shabda_dhatu_samasa", "sandhi", "kosha",
    "pramanam", "alankara_chandas", "vistrita_vyakhyanam", "tatparyam", "kannada_tatparya"
  ],
  "properties": {
    "metadata": {
      "type": "object",
      "additionalProperties": false,
      "required": ["source_text", "sarga", "shloka_number", "original_shloka"],
      "properties": {
        "source_text": { "type": "string" },
        "sarga": { "type": "string" },
        "shloka_number": { "type": "string" },
        "original_shloka": { "type": "string" }
      }
    },
    "avataranika": { "type": "string" },
    "padaccheda": { "type": "string" },
    "anvaya": { "type": "string" },
    "anvayartha": {
      "type": "array",
      "items": {
        "type": "object",
        "additionalProperties": false,
        "required": ["word", "kannada_meaning", "sanskrit_meaning"],
        "properties": {
          "word": { "type": "string" },
          "kannada_meaning": { "type": "string" },
          "sanskrit_meaning": { "type": "string" }
        }
      }
    },
    "shabda_dhatu_samasa": {
      "type": "array",
      "items": {
        "type": "object",
        "additionalProperties": false,
        "required": ["word", "grammatical_description", "samasa_vigraha", "dhatu_forms"],
        "properties": {
          "word": { "type": "string" },
          "grammatical_description": { "type": "string" },
          "samasa_vigraha": { "type": "string" },
          "dhatu_forms": { "type": "string" }
        }
      }
    },
    "sandhi": {
      "type": "array",
      "items": {
        "type": "object",
        "additionalProperties": false,
        "required": ["sandhi_pada", "split", "sandhi_type"],
        "properties": {
          "sandhi_pada": { "type": "string" },
          "split": { "type": "string" },
          "sandhi_type": { "type": "string" }
        }
      }
    },
    "kosha": {
      "type": "array",
      "items": {
        "type": "object",
        "additionalProperties": false,
        "required": ["word", "citation"],
        "properties": {
          "word": { "type": "string" },
          "citation": { "type": "string" }
        }
      }
    },
    "pramanam": {
      "type": "array",
      "items": {
        "type": "object",
        "additionalProperties": false,
        "required": ["topic", "quotes"],
        "properties": {
          "topic": { "type": "string" },
          "quotes": {
            "type": "array",
            "items": {
              "type": "object",
              "additionalProperties": false,
              "required": ["pramana_type", "quote", "source"],
              "properties": {
                "pramana_type": { "type": "string" },
                "quote": { "type": "string" },
                "source": { "type": "string" }
              }
            }
          }
        }
      }
    },
    "alankara_chandas": {
      "type": "object",
      "additionalProperties": false,
      "required": ["alankaras", "chandas"],
      "properties": {
        "alankaras": {
          "type": "array",
          "items": {
            "type": "object",
            "additionalProperties": false,
            "required": ["name", "explanation", "lakshana"],
            "properties": {
              "name": { "type": "string" },
              "explanation": { "type": "string" },
              "lakshana": { "type": "string" }
            }
          }
        },
        "chandas": {
          "type": "object",
          "additionalProperties": false,
          "required": ["meter_name", "lakshana", "gana_breakdown"],
          "properties": {
            "meter_name": { "type": "string" },
            "lakshana": { "type": "string" },
            "gana_breakdown": { "type": "string" }
          }
        }
      }
    },
    "vistrita_vyakhyanam": {
      "type": "array",
      "items": {
        "type": "object",
        "additionalProperties": false,
        "required": ["term", "explanation"],
        "properties": {
          "term": { "type": "string" },
          "explanation": { "type": "string" }
        }
      }
    },
    "tatparyam": { "type": "string" },
    "kannada_tatparya": { "type": "string" }
  }
}
```
