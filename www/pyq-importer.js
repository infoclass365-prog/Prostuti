// PYQ Bulk Text-to-JSON Importer (Offline Parser + Optional Gemini AI Solver)

const PYQ_SAMPLE_TEXT = `1. Who founded the 'Atmiya Sabha' in Calcutta in 1815?
A) Ishwar Chandra Vidyasagar
B) Raja Ram Mohan Roy
C) Debendranath Tagore
D) Keshab Chandra Sen
Answer: B
Explanation: Raja Ram Mohan Roy founded the Atmiya Sabha in 1815 to campaign against social evils.

2. ভারতীয় সংবিধানের কোন অনুচ্ছেদে অস্পৃশ্যতা নিষিদ্ধ করা হয়েছে?
ক) অনুচ্ছেদ ১৪
খ) অনুচ্ছেদ ১৫
গ) অনুচ্ছেদ ১৭
ঘ) অনুচ্ছেদ ১৯
উত্তর: গ
ব্যাখ্যা: সংবিধানের ১৭ নম্বর অনুচ্ছেদে অস্পৃশ্যতা বিলুপ্ত করা হয়েছে।`;

function hasBengali(str) {
  return /[\u0980-\u09FF]/.test(str || "");
}

function mapAnswerLetterToIndex(token) {
  const t = (token || "").trim().toUpperCase();
  const map = {
    A: 0, B: 1, C: 2, D: 3,
    "1": 0, "2": 1, "3": 2, "4": 3,
    "ক": 0, "খ": 1, "গ": 2, "ঘ": 3
  };
  return map[t] !== undefined ? map[t] : 0;
}

// 1. Fast Offline Regex Parser for Structured English & Bengali PYQs
function parsePyqTextOffline(rawText, defaultSection = "General") {
  const normalized = rawText.replace(/\r\n/g, "\n").trim();
  if (!normalized) throw new Error("Please paste some questions first.");

  // Split into question blocks whenever a line starts with Q1., 1., ১., প্রশ্ন ১. etc.
  const blocks = normalized
    .split(/\n(?=(?:Q\.?\s*\d+|প্রশ্ন\s*[\d০-৯]+|\d+|[০-৯]+)\s*[\.\)\-:])/i)
    .map(b => b.trim())
    .filter(Boolean);

  const questions = [];

  for (const block of blocks) {
    const lines = block.split("\n").map(l => l.trim()).filter(Boolean);
    let qLines = [];
    let opts = ["", "", "", ""];
    let answer = 0;
    let expLines = [];
    let mode = "q"; // q | opt | exp

    const optStartRegex = /^\(?([A-Da-dকখগঘ])[\)\.\-:]\s*(.+)$/;
    const ansRegex = /^(?:Ans(?:wer)?|Correct\s*Ans(?:wer)?|উত্তর)\s*[:ঃ\-]?\s*\(?([A-Da-d1-4কখগঘ])\)?/i;
    const expRegex = /^(?:Exp(?:lanation)?|Sol(?:ution)?|ব্যাখ্যা|সমাধান)\s*[:ঃ\-]\s*(.*)$/i;

    for (let i = 0; i < lines.length; i++) {
      let line = lines[i];

      // Strip leading question number on first line
      if (i === 0) {
        line = line.replace(/^(?:Q\.?\s*\d+|প্রশ্ন\s*[\d০-৯]+|\d+|[০-৯]+)\s*[\.\)\-:]\s*/i, "");
      }

      const expMatch = line.match(expRegex);
      if (expMatch) {
        mode = "exp";
        if (expMatch[1]) expLines.push(expMatch[1].trim());
        continue;
      }

      const ansMatch = line.match(ansRegex);
      if (ansMatch) {
        answer = mapAnswerLetterToIndex(ansMatch[1]);
        mode = "ans";
        continue;
      }

      // Handle multiple options on one line (e.g., "A) foo  B) bar  C) baz  D) qux")
      const inlineOpts = [...line.matchAll(/(?:^|\s)\(?([A-Da-dকখগঘ])[\)\.]\s*([^\n]+?)(?=(?:\s+\(?[A-Da-dকখগঘ][\)\.]\s)|$)/g)];
      if (inlineOpts.length >= 2) {
        mode = "opt";
        inlineOpts.forEach(m => {
          const idx = mapAnswerLetterToIndex(m[1]);
          opts[idx] = cleanText(m[2]);
        });
        continue;
      }

      const optMatch = line.match(optStartRegex);
      if (optMatch) {
        mode = "opt";
        const idx = mapAnswerLetterToIndex(optMatch[1]);
        opts[idx] = cleanText(optMatch[2]);
        continue;
      }

      if (mode === "q") qLines.push(line);
      else if (mode === "exp") expLines.push(line);
    }

    const qText = cleanText(qLines.join(" "));
    const expText = cleanText(expLines.join(" "));
    if (!qText || opts.filter(Boolean).length < 2) continue;

    const isBn = hasBengali(qText);
    questions.push({
      section: defaultSection,
      q_en: isBn ? "" : qText,
      q_bn: isBn ? qText : "",
      options_en: isBn ? ["", "", "", ""] : opts,
      options_bn: isBn ? opts : ["", "", "", ""],
      answer,
      exp_en: isBn ? "" : expText,
      exp_bn: isBn ? expText : ""
    });
  }

  if (!questions.length) {
    throw new Error(
      "Could not detect formatted questions. Use 'Load Sample' to see the offline format, or click 'AI Parse, Solve & Translate' for messy PDF text."
    );
  }
  return questions;
}

// 2. Smart AI Parser: extracts messy PDF text, solves missing answers, & translates to Bilingual
async function parsePyqTextWithAI(rawText, examName, onProgress) {
  const apiKey = AI_CONFIG.getKey();
  if (!apiKey) {
    throw new Error("Please save your Gemini API key (top right 'AI Key' button) to use AI Parse & Solve.");
  }

  // Split large pasted papers into ~4,500-character chunks so AI never cuts off
  const chunks = [];
  const paragraphs = rawText.replace(/\r\n/g, "\n").split(/\n\s*\n/);
  let current = "";
  for (const p of paragraphs) {
    if ((current + "\n\n" + p).length > 4500 && current) {
      chunks.push(current.trim());
      current = p;
    } else {
      current = current ? `${current}\n\n${p}` : p;
    }
  }
  if (current.trim()) chunks.push(current.trim());

  const model = AI_CONFIG.getModel();
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`;
  const allQuestions = [];

  for (let i = 0; i < chunks.length; i++) {
    if (onProgress) {
      onProgress(`AI parsing chunk ${i + 1}/${chunks.length} (${allQuestions.length} Qs extracted)...`);
    }

    const prompt = `
Extract ALL Multiple Choice Questions from this raw ${examName} Previous Year Question paper text.
If an answer or explanation is missing in the text, solve it accurately and add a concise explanation.
Translate every question, option, and explanation so BOTH English and Bengali (বাংলা) are complete and accurate.

RAW PAPER TEXT:
"""
${chunks[i]}
"""

STRICT RULES:
1. Return ONLY a valid JSON array. No markdown fences or commentary.
2. Plain UTF-8 only (never HTML entities like &#39;).
3. Exact object schema:
{
  "section": "Subject name (e.g., General Studies, Arithmetic, English, Pedagogy)",
  "q_en": "Question in English",
  "q_bn": "Question in Bengali",
  "options_en": ["Option A", "Option B", "Option C", "Option D"],
  "options_bn": ["বিকল্প ক", "বিকল্প খ", "বিকল্প গ", "বিকল্প ঘ"],
  "answer": 0,
  "exp_en": "Short explanation in English",
  "exp_bn": "সংক্ষিপ্ত ব্যাখ্যা বাংলায়"
}
`;

    const res = await fetch(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-goog-api-key": apiKey
      },
      body: JSON.stringify({
        contents: [{ role: "user", parts: [{ text: prompt }] }],
        generationConfig: { temperature: 0.2, responseMimeType: "application/json" }
      })
    });

    if (!res.ok) {
      const errData = await res.json().catch(() => ({}));
      throw new Error(`Gemini API Error (HTTP ${res.status}): ${errData?.error?.message || "Busy, retry shortly."}`);
    }

    const data = await res.json();
    let raw = data?.candidates?.[0]?.content?.parts?.[0]?.text || "";
    raw = raw.replace(/^```json\s*/i, "").replace(/```$/i, "").trim();
    const parsed = JSON.parse(raw);

    if (Array.isArray(parsed)) {
      parsed.forEach(q => {
        allQuestions.push({
          section: cleanText(q.section || "General"),
          q_en: cleanText(q.q_en || ""),
          q_bn: cleanText(q.q_bn || ""),
          options_en: Array.isArray(q.options_en) && q.options_en.length === 4 ? q.options_en.map(cleanText) : ["A", "B", "C", "D"],
          options_bn: Array.isArray(q.options_bn) && q.options_bn.length === 4 ? q.options_bn.map(cleanText) : ["ক", "খ", "গ", "ঘ"],
          answer: Number.isInteger(q.answer) && q.answer >= 0 && q.answer <= 3 ? q.answer : 0,
          exp_en: cleanText(q.exp_en || ""),
          exp_bn: cleanText(q.exp_bn || "")
        });
      });
    }

    if (i < chunks.length - 1) await new Promise(r => setTimeout(r, 2500));
  }

  if (!allQuestions.length) throw new Error("AI could not find any MCQs in the pasted text.");
  return allQuestions;
}

// 3. Download any PYQ set as a clean UTF-8 .json file (ready to save in repo)
function downloadPyqJson(setObj) {
  const blob = new Blob([JSON.stringify(setObj, null, 2)], { type: "application/json;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  const safeName = cleanText(setObj.title).toLowerCase().replace(/[^a-z0-9]+/g, "-");
  a.href = url;
  a.download = `${safeName}.json`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}
