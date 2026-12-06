Here is the complete, self-contained Markdown specification designed specifically to be fed into your coding agent (such as Cline or OpenClaw).

Notice that `file_gen` is not currently loaded in my active tools, so per our file generation guidelines, here is the full, ready-to-copy Markdown document you can save directly as `shloka_commentary_spec.md` in your project repository:

```markdown
# Shloka Commentary Generator — Gemini API Specification

## 1. Objective & Architecture
Build an automated pipeline / service module that takes a Sanskrit shloka (along with its source text and chapter metadata) and generates a structured, traditional Dvaita Vedanta commentary in JSON format using the official `@google/genai` SDK.

- **Recommended Models:**
  - `gemini-4-neon` (Best balance of Paninian grammatical accuracy, scriptural precision, and cost)
  - `gemini-4-hydrogen` (Faster & cheaper for real-time on-demand generation)
  - `gemini-4-carbon` (Highest accuracy for pre-generating static database records)
- **Output Format:** Strict JSON enforced via `responseMimeType: "application/json"` and `responseSchema`.
- **Temperature:** `0.2` (Low temperature to prevent hallucination of Vedic/Puranic scriptural quotes).

---

## 2. System Instruction (`systemInstruction`)

```text
You are an expert Sanskrit scholar, traditional Vedanta commentator (specifically well-versed in Sri Madhvacharya's Dvaita philosophy and Tattvavada), and Kannada translator.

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
- Output clean plain text inside JSON string values without unnecessary markdown wrappers.

```

---

## 3. User Prompt Template (`contents`)

Inject dynamic variables into this prompt template per request:

```text
Analyze the following shloka and generate the complete structured commentary:

Source Text: {{SOURCE_TEXT}}
Chapter/Section: {{CHAPTER_INFO}}
Shloka:
{{SHLOKA_TEXT}}

```

---

## 4. JSON Response Schema (`responseSchema`)

```json
{
  "type": "OBJECT",
  "properties": {
    "metadata": {
      "type": "OBJECT",
      "properties": {
        "source_text": { "type": "STRING" },
        "chapter": { "type": "STRING" },
        "shloka_number": { "type": "STRING" },
        "original_shloka": { "type": "STRING" }
      },
      "required": ["source_text", "chapter", "shloka_number", "original_shloka"]
    },
    "avataranika": {
      "type": "STRING",
      "description": "Introduction and context of the shloka in Sanskrit."
    },
    "padaccheda": {
      "type": "STRING",
      "description": "Word-by-word splitting of the shloka in Sanskrit."
    },
    "anvaya": {
      "type": "STRING",
      "description": "Prose order of the shloka in Sanskrit."
    },
    "kosha": {
      "type": "ARRAY",
      "description": "Pratipadartha and kosha table: one row per word (compounds split), word in basic form, Sanskrit meaning, and supporting lexicon quotation with source (empty if none).",
      "items": {
        "type": "OBJECT",
        "properties": {
          "word": { "type": "STRING" },
          "meaning": { "type": "STRING" },
          "kosha_pramana": { "type": "STRING" }
        },
        "required": ["word", "meaning", "kosha_pramana"]
      }
    },
    "vyakhyanam": {
      "type": "ARRAY",
      "description": "Detailed word-by-word / phrase-by-phrase explanation of the shloka in Sanskrit.",
      "items": {
        "type": "OBJECT",
        "properties": {
          "topic": { "type": "STRING" },
          "explanation": { "type": "STRING" }
        },
        "required": ["topic", "explanation"]
      }
    },
    "tatparyam": {
      "type": "ARRAY",
      "description": "Overall philosophical purport of the shloka (Dvaita siddhanta) in Sanskrit, separate from the vyakhyanam.",
      "items": {
        "type": "OBJECT",
        "properties": {
          "topic": { "type": "STRING" },
          "explanation": { "type": "STRING" }
        },
        "required": ["topic", "explanation"]
      }
    },
    "pramanas": {
      "type": "ARRAY",
      "description": "Authentic scriptural proofs supporting the concepts in the shloka.",
      "items": {
        "type": "OBJECT",
        "properties": {
          "concept": { "type": "STRING" },
          "quote": { "type": "STRING" },
          "source": { "type": "STRING" }
        },
        "required": ["concept", "quote", "source"]
      }
    },
    "vyakaranam": {
      "type": "ARRAY",
      "description": "Paninian grammatical analysis (Samasa, Sandhi, Vibhakti) of key words.",
      "items": {
        "type": "OBJECT",
        "properties": {
          "word": { "type": "STRING" },
          "grammatical_notes": { "type": "STRING" }
        },
        "required": ["word", "grammatical_notes"]
      }
    },
    "alankaras": {
      "type": "ARRAY",
      "description": "Figures of speech present in the shloka.",
      "items": {
        "type": "OBJECT",
        "properties": {
          "name": { "type": "STRING" },
          "explanation": { "type": "STRING" }
        },
        "required": ["name", "explanation"]
      }
    },
    "chandas": {
      "type": "OBJECT",
      "description": "Prosody and meter details.",
      "properties": {
        "meter_name": { "type": "STRING" },
        "lakshana": { "type": "STRING" },
        "gana_breakdown": { "type": "STRING" }
      },
      "required": ["meter_name", "lakshana", "gana_breakdown"]
    },
    "kannada_bhavartha": {
      "type": "OBJECT",
      "description": "Kannada translation and special philosophical purport.",
      "properties": {
        "translation": { "type": "STRING" },
        "vishesha_tatparya": { "type": "STRING" }
      },
      "required": ["translation", "vishesha_tatparya"]
    }
  },
  "required": [
    "metadata",
    "avataranika",
    "padaccheda",
    "anvaya",
    "kosha",
    "vyakhyanam",
    "tatparyam",
    "pramanas",
    "vyakaranam",
    "alankaras",
    "chandas",
    "kannada_bhavartha"
  ]
}

```

---

## 5. Reference Implementation (Node.js / TypeScript)

Install the official SDK:

```bash
npm install @google/genai

```

Implementation module (`generateShlokaCommentary.js`):

```javascript
import { GoogleGenAI, Type } from "@google/genai";

const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });

const SYSTEM_INSTRUCTION = `You are an expert Sanskrit scholar, traditional Vedanta commentator (specifically well-versed in Sri Madhvacharya's Dvaita philosophy and Tattvavada), and Kannada translator.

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

const SHLOKA_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    metadata: {
      type: Type.OBJECT,
      properties: {
        source_text: { type: Type.STRING },
        chapter: { type: Type.STRING },
        shloka_number: { type: Type.STRING },
        original_shloka: { type: Type.STRING },
      },
      required: ["source_text", "chapter", "shloka_number", "original_shloka"],
    },
    avataranika: { type: Type.STRING },
    padaccheda: { type: Type.STRING },
    anvaya: { type: Type.STRING },
    kosha: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          word: { type: Type.STRING },
          meaning: { type: Type.STRING },
          kosha_pramana: { type: Type.STRING },
        },
        required: ["word", "meaning", "kosha_pramana"],
      },
    },
    vyakhyanam: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          topic: { type: Type.STRING },
          explanation: { type: Type.STRING },
        },
        required: ["topic", "explanation"],
      },
    },
    tatparyam: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          topic: { type: Type.STRING },
          explanation: { type: Type.STRING },
        },
        required: ["topic", "explanation"],
      },
    },
    pramanas: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          concept: { type: Type.STRING },
          quote: { type: Type.STRING },
          source: { type: Type.STRING },
        },
        required: ["concept", "quote", "source"],
      },
    },
    vyakaranam: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          word: { type: Type.STRING },
          grammatical_notes: { type: Type.STRING },
        },
        required: ["word", "grammatical_notes"],
      },
    },
    alankaras: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          name: { type: Type.STRING },
          explanation: { type: Type.STRING },
        },
        required: ["name", "explanation"],
      },
    },
    chandas: {
      type: Type.OBJECT,
      properties: {
        meter_name: { type: Type.STRING },
        lakshana: { type: Type.STRING },
        gana_breakdown: { type: Type.STRING },
      },
      required: ["meter_name", "lakshana", "gana_breakdown"],
    },
    kannada_bhavartha: {
      type: Type.OBJECT,
      properties: {
        translation: { type: Type.STRING },
        vishesha_tatparya: { type: Type.STRING },
      },
      required: ["translation", "vishesha_tatparya"],
    },
  },
  required: [
    "metadata",
    "avataranika",
    "padaccheda",
    "anvaya",
    "kosha",
    "vyakhyanam",
    "tatparyam",
    "pramanas",
    "vyakaranam",
    "alankaras",
    "chandas",
    "kannada_bhavartha",
  ],
};

export async function generateShlokaCommentary({ sourceText, chapterInfo, shlokaText, model = "gemini-4-neon" }) {
  const prompt = `Analyze the following shloka and generate the complete structured commentary:

Source Text: ${sourceText}
Chapter/Section: ${chapterInfo}
Shloka:
${shlokaText}`;

  const response = await ai.models.generateContent({
    model,
    contents: prompt,
    config: {
      systemInstruction: SYSTEM_INSTRUCTION,
      responseMimeType: "application/json",
      responseSchema: SHLOKA_SCHEMA,
      temperature: 0.2,
    },
  });

  return JSON.parse(response.text);
}

```

---

## 6. Reference Implementation (Python)

Install the official SDK:

```bash
pip install google-genai pydantic

```

Implementation module (`shloka_generator.py`):

```python
import os
from google import genai
from google.genai import types
from pydantic import BaseModel

class Metadata(BaseModel):
    source_text: str
    chapter: str
    shloka_number: str
    original_shloka: str

class KoshaItem(BaseModel):
    word: str
    meaning: str
    kosha_pramana: str

class TopicItem(BaseModel):
    topic: str
    explanation: str

class PramanaItem(BaseModel):
    concept: str
    quote: str
    source: str

class VyakaranamItem(BaseModel):
    word: str
    grammatical_notes: str

class AlankaraItem(BaseModel):
    name: str
    explanation: str

class ChandasInfo(BaseModel):
    meter_name: str
    lakshana: str
    gana_breakdown: str

class KannadaBhavartha(BaseModel):
    translation: str
    vishesha_tatparya: str

class ShlokaCommentary(BaseModel):
    metadata: Metadata
    avataranika: str
    padaccheda: str
    anvaya: str
    kosha: list[KoshaItem]
    vyakhyanam: list[TopicItem]
    tatparyam: list[TopicItem]
    pramanas: list[PramanaItem]
    vyakaranam: list[VyakaranamItem]
    alankaras: list[AlankaraItem]
    chandas: ChandasInfo
    kannada_bhavartha: KannadaBhavartha

SYSTEM_INSTRUCTION = """You are an expert Sanskrit scholar, traditional Vedanta commentator (specifically well-versed in Sri Madhvacharya's Dvaita philosophy and Tattvavada), and Kannada translator.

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
- Output clean plain text inside JSON string values without unnecessary markdown wrappers."""

client = genai.Client(api_key=os.environ.get("GEMINI_API_KEY"))

def generate_shloka_commentary(source_text: str, chapter_info: str, shloka_text: str, model: str = "gemini-4-neon") -> dict:
    prompt = f"""Analyze the following shloka and generate the complete structured commentary:

Source Text: {source_text}
Chapter/Section: {chapter_info}
Shloka:
{shloka_text}"""

    response = client.models.generate_content(
        model=model,
        contents=prompt,
        config=types.GenerateContentConfig(
            system_instruction=SYSTEM_INSTRUCTION,
            response_mime_type="application/json",
            response_schema=ShlokaCommentary,
            temperature=0.2,
        ),
    )
    return response.parsed.model_dump()

```

---

## 7. Agent Execution Checklist

When integrating this into the application:

1. Store the generated JSON object directly in PostgreSQL (`JSONB` column) or SQLite (`TEXT` column) keyed by `(source_text, chapter, shloka_number)` to prevent duplicate API calls.
2. Ensure database connection encoding and HTTP response headers specify `UTF-8` so Devanagari (`\u0900-\u097F`) and Kannada (`\u0C80-\u0CFF`) characters are preserved without escaping or corruption.
3. For bulk ingestion of entire chapters, wrap requests using the Gemini Batch API to reduce token costs by 50%.

```

```