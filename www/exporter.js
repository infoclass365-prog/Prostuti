// Cleanly decode any HTML entities (e.g., &#39;, &quot;, &amp;) into pure UTF-8 text
function cleanText(str) {
  if (!str) return "";
  const txt = document.createElement("textarea");
  txt.innerHTML = String(str);
  return txt.value.replace(/\s+/g, " ").trim();
}

function formatQuestionText(q, lang) {
  const en = cleanText(q.q_en);
  const bn = cleanText(q.q_bn);
  if (lang === "en") return en || bn;
  if (lang === "bn") return bn || en;
  return en && bn && en !== bn ? `${en}\n${bn}` : (en || bn);
}

function formatOptionText(q, idx, lang) {
  const en = cleanText(q.options_en?.[idx] || "");
  const bn = cleanText(q.options_bn?.[idx] || "");
  if (lang === "en") return en || bn;
  if (lang === "bn") return bn || en;
  return en && bn && en !== bn ? `${en} / ${bn}` : (en || bn);
}

function formatExplanationText(q, lang) {
  const en = cleanText(q.exp_en);
  const bn = cleanText(q.exp_bn);
  if (lang === "en") return en || bn;
  if (lang === "bn") return bn || en;
  return en && bn && en !== bn ? `${en}\n${bn}` : (en || bn);
}

// 1. Clean UTF-8 Plain Text (.txt) Exporter
function exportToTxt(setObj, lang = "bilingual", includeAnswers = true) {
  const letters = ["A", "B", "C", "D"];
  let out = [];
  out.push(`====================================================`);
  out.push(`${cleanText(setObj.title)}`);
  out.push(`Exam: ${cleanText(setObj.exam)} | Questions: ${setObj.questions.length} | Time: ${setObj.durationMin} min | Negative: -${setObj.negativeMark}`);
  out.push(`====================================================\n`);

  setObj.questions.forEach((q, i) => {
    out.push(`Q${i + 1}. ${formatQuestionText(q, lang)}`);
    for (let k = 0; k < 4; k++) {
      out.push(`${letters[k]}) ${formatOptionText(q, k, lang)}`);
    }
    if (includeAnswers) {
      const ansLetter = letters[q.answer] || "A";
      out.push(`Answer: ${ansLetter}) ${formatOptionText(q, q.answer, lang)}`);
      const exp = formatExplanationText(q, lang);
      if (exp) out.push(`Explanation: ${exp}`);
    }
    out.push("");
  });

  const blob = new Blob([out.join("\n")], { type: "text/plain;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  const safeName = cleanText(setObj.title).toLowerCase().replace(/[^a-z0-9]+/g, "-");
  a.href = url;
  a.download = `${safeName}-${lang}.txt`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

// 2. Bengali-Safe Printable PDF Exporter (via @media print)
function exportToPdf(setObj, lang = "bilingual", includeAnswers = true, separateKey = true) {
  const letters = ["A", "B", "C", "D"];
  const printArea = document.getElementById("print-area");

  const qHtml = setObj.questions.map((q, i) => {
    const qText = formatQuestionText(q, lang).replace(/\n/g, "<br/>");
    const optsHtml = [0, 1, 2, 3].map(k =>
      `<div><strong>${letters[k]})</strong> ${formatOptionText(q, k, lang)}</div>`
    ).join("");

    let inlineAns = "";
    if (includeAnswers && !separateKey) {
      const ansLetter = letters[q.answer] || "A";
      const exp = formatExplanationText(q, lang).replace(/\n/g, "<br/>");
      inlineAns = `
        <div class="print-ans">
          <strong>Answer: ${ansLetter}</strong><br/>
          <em>Explanation:</em> ${exp}
        </div>`;
    }

    return `
      <div class="print-q">
        <div class="print-q-title">Q${i + 1}. ${qText}</div>
        <div class="print-opts">${optsHtml}</div>
        ${inlineAns}
      </div>`;
  }).join("");

  let keyHtml = "";
  if (includeAnswers && separateKey) {
    const rows = setObj.questions.map((q, i) => {
      const ansLetter = letters[q.answer] || "A";
      const exp = formatExplanationText(q, lang).replace(/\n/g, "<br/>");
      return `<div class="print-q"><strong>Q${i + 1}: ${ansLetter}) ${formatOptionText(q, q.answer, lang)}</strong><br/>${exp}</div>`;
    }).join("");
    keyHtml = `
      <div class="page-break">
        <div class="print-header"><h2>Answer Key &amp; Explanations</h2></div>
        ${rows}
      </div>`;
  }

  printArea.innerHTML = `
    <div class="print-header">
      <h1>${cleanText(setObj.title)}</h1>
      <div class="print-meta">
        Exam: ${cleanText(setObj.exam)} | Total Questions: ${setObj.questions.length} |
        Duration: ${setObj.durationMin} mins | Negative Marking: -${setObj.negativeMark}
      </div>
    </div>
    ${qHtml}
    ${keyHtml}
  `;

  window.print();
}
