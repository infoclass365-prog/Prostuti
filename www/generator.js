// Gemini AI MCQ & Chunked Full-Mock Generator
const AI_CONFIG = {
  getKey: () => localStorage.getItem("exammcq_gemini_key") || "",
  setKey: (k) => localStorage.setItem("exammcq_gemini_key", k.trim()),
  getModel: () => localStorage.getItem("exammcq_gemini_model") || "gemini-3.8-flash",
  setModel: (m) => localStorage.setItem("exammcq_gemini_model", m)
};

// Core Gemini REST call with strict JSON output
async function callGeminiForBatch({ exam, section, topic, count, difficulty, notes, avoidList = [] }) {
  const apiKey = AI_CONFIG.getKey();
  if (!apiKey) {
    throw new Error("Please save your Gemini API key in AI Settings (top right) first.");
  }

  const model = AI_CONFIG.getModel();
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`;

  const avoidText = avoidList.length
    ? `\nDo NOT repeat or closely paraphrase these already generated questions:\n- ${avoidList.slice(-25).join("\n- ")}`
    : "";

  const notesText = notes
    ? `\nBase the questions strictly on these study notes:\n"""\n${notes.slice(0, 6000)}\n"""`
    : "";

  const prompt = `
You are an expert competitive exam question setter for Indian government exams (WBPSC, WBCS, SSC, Railway RRB, WB Primary TET).

Generate EXACTLY ${count} high-quality, factually accurate, exam-standard Multiple Choice Questions (MCQs).
- Target Exam: ${exam}
- Section / Subject: ${section}
- Specific Topic: ${topic || section}
- Difficulty: ${difficulty || "Exam-Level"}
${notesText}
${avoidText}

STRICT RULES:
1. Return ONLY a valid JSON array of ${count} objects. No markdown fences, no extra text.
2. Every question MUST be bilingual: accurate English AND natural, grammatically correct Bengali (বাংলা).
3. Use plain UTF-8 characters only. NEVER use HTML entities like &#39;, &quot;, or &amp;.
4. Each object MUST have this exact structure:
{
  "section": "${section}",
  "q_en": "Question in English",
  "q_bn": "Question in Bengali",
  "options_en": ["Option A", "Option B", "Option C", "Option D"],
  "options_bn": ["বিকল্প ক", "বিকল্প খ", "বিকল্প গ", "বিকল্প ঘ"],
  "answer": 0,
  "exp_en": "Short, clear explanation in English",
  "exp_bn": "সংক্ষিপ্ত ও স্পষ্ট ব্যাখ্যা বাংলায়"
}
5. "answer" must be an integer 0, 1, 2, or 3 corresponding to the single unambiguously correct option.
`;

  const res = await fetch(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-goog-api-key": apiKey
    },
    body: JSON.stringify({
      contents: [{ role: "user", parts: [{ text: prompt }] }],
      generationConfig: {
        temperature: 0.5,
        responseMimeType: "application/json"
      }
    })
  });

  if (!res.ok) {
    const errData = await res.json().catch(() => ({}));
    const msg = errData?.error?.message || `HTTP ${res.status}`;
    if (res.status === 429) {
      throw new Error("Rate limit hit (HTTP 429). Wait 15–30 seconds and try again, or switch to gemini-3.5-flash-lite.");
    }
    throw new Error(`Gemini API Error: ${msg}`);
  }

  const data = await res.json();
  let rawText = data?.candidates?.[0]?.content?.parts?.[0]?.text || "";
  rawText = rawText.replace(/^```json\s*/i, "").replace(/```$/i, "").trim();

  const parsed = JSON.parse(rawText);
  if (!Array.isArray(parsed) || !parsed.length) {
    throw new Error("AI returned an empty or invalid question list.");
  }

  // Sanitize & normalize every question
  return parsed.map(q => ({
    section: q.section || section,
    q_en: cleanText(q.q_en || ""),
    q_bn: cleanText(q.q_bn || ""),
    options_en: Array.isArray(q.options_en) && q.options_en.length === 4 ? q.options_en.map(cleanText) : ["A", "B", "C", "D"],
    options_bn: Array.isArray(q.options_bn) && q.options_bn.length === 4 ? q.options_bn.map(cleanText) : ["ক", "খ", "গ", "ঘ"],
    answer: Number.isInteger(q.answer) && q.answer >= 0 && q.answer <= 3 ? q.answer : 0,
    exp_en: cleanText(q.exp_en || ""),
    exp_bn: cleanText(q.exp_bn || "")
  }));
}

// Helper: sleep between chunks to stay safely under free-tier RPM limits
function sleep(ms) {
  return new Promise(r => setTimeout(r, ms));
}

// 1. Custom Set Generator (automatically chunks if count > 20)
async function generateCustomMcqSet({ exam, topic, count, difficulty, notes, onProgress }) {
  const BATCH_SIZE = 20;
  const allQuestions = [];
  const totalBatches = Math.ceil(count / BATCH_SIZE);

  for (let b = 0; b < totalBatches; b++) {
    const remaining = count - allQuestions.length;
    const batchCount = Math.min(BATCH_SIZE, remaining);
    if (onProgress) {
      onProgress(`Generating batch ${b + 1} of ${totalBatches} (${allQuestions.length}/${count} Qs ready)...`);
    }

    const batch = await callGeminiForBatch({
      exam,
      section: topic || "General",
      topic,
      count: batchCount,
      difficulty,
      notes,
      avoidList: allQuestions.map(q => q.q_en)
    });

    allQuestions.push(...batch);
    if (b < totalBatches - 1) await sleep(2500);
  }

  return allQuestions;
}

// 2. Chunked Full-Length Mock Test Generator (section by section)
async function generateFullLengthMockAI(blueprint, scaleFactor = 1, onProgress) {
  const BATCH_SIZE = 20;
  const allQuestions = [];

  for (let s = 0; s < blueprint.sections.length; s++) {
    const sec = blueprint.sections[s];
    const targetSecCount = Math.max(5, Math.round(sec.count * scaleFactor));
    let secCollected = 0;

    while (secCollected < targetSecCount) {
      const batchCount = Math.min(BATCH_SIZE, targetSecCount - secCollected);
      if (onProgress) {
        onProgress(
          `Section ${s + 1}/${blueprint.sections.length}: ${sec.name} (${secCollected}/${targetSecCount}) — Total: ${allQuestions.length} Qs`
        );
      }

      const batch = await callGeminiForBatch({
        exam: blueprint.name,
        section: sec.name,
        topic: `${blueprint.name} ${sec.name} official syllabus`,
        count: batchCount,
        difficulty: "Exam-Level",
        avoidList: allQuestions.map(q => q.q_en)
      });

      allQuestions.push(...batch);
      secCollected += batch.length;
      await sleep(3000); // Respect free-tier rate limits between chunks
    }
  }

  return allQuestions;
}
