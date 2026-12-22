// Application State
const state = {
  lang: "bilingual",
  customSets: JSON.parse(localStorage.getItem("exammcq_custom_sets") || "[]"),
  activeExam: null,
  timerId: null
};

function getAllSets() {
  return [...DAILY_SETS, ...PYQ_SETS, ...state.customSets];
}

// Language Helpers for UI
function renderText(en, bn, lang = state.lang) {
  if (lang === "en") return en || bn || "";
  if (lang === "bn") return bn || en || "";
  if (en && bn && en !== bn) return `${en}<div class="q-sub">${bn}</div>`;
  return en || bn || "";
}

function renderInline(en, bn, lang = state.lang) {
  if (lang === "en") return en || bn || "";
  if (lang === "bn") return bn || en || "";
  return en && bn && en !== bn ? `${en} / ${bn}` : (en || bn || "");
}

// Tab Switching
document.querySelectorAll("#main-tabs .tab").forEach(btn => {
  btn.addEventListener("click", () => {
    closeOverlays();
    document.querySelectorAll("#main-tabs .tab").forEach(b => b.classList.remove("active"));
    document.querySelectorAll(".tab-panel").forEach(p => p.classList.remove("active"));
    btn.classList.add("active");
    document.getElementById(`tab-${btn.dataset.tab}`).classList.add("active");
  });
});

document.getElementById("global-lang").addEventListener("change", e => {
  state.lang = e.target.value;
  renderAllTabs();
  if (state.activeExam) renderExamQuestion();
});

function closeOverlays() {
  clearInterval(state.timerId);
  state.activeExam = null;
  document.getElementById("exam-view").classList.add("hidden");
  document.getElementById("result-view").classList.add("hidden");
  document.getElementById("study-view").classList.add("hidden");
  document.getElementById("main-content").classList.remove("hidden");
}

// ================= TAB 1: DAILY SETS =================
function renderDailyTab() {
  const el = document.getElementById("tab-daily");
  el.innerHTML = `
    <div class="section-header">
      <h2>Daily Subject-Wise MCQ Sets</h2>
      <span class="badge green">Auto-Updated Daily</span>
    </div>
    <div class="grid">
      ${DAILY_SETS.map(s => `
        <div class="card">
          <div><span class="badge">${s.exam}</span> <span class="badge amber">${s.date}</span></div>
          <h3>${s.title}</h3>
          <div class="meta">
            <span>Subject: ${s.subject}</span>
            <span>${s.questions.length} Qs • ${s.durationMin} min</span>
            <span>Negative: -${s.negativeMark}</span>
          </div>
          <div class="btn-row">
            <button class="btn btn-primary" onclick="startExamById('${s.id}', 'strict')">Start Mock Test</button>
            <button class="btn btn-outline" onclick="openStudyMode('${s.id}')">Study Answers</button>
          </div>
        </div>
      `).join("")}
    </div>
  `;
}

// ================= TAB 2: FULL-LENGTH MOCK TEST =================
function renderFullMockTab() {
  const el = document.getElementById("tab-fullmock");
  el.innerHTML = `
    <div class="section-header">
      <h2>Full-Length Mock Test Simulator (CBT)</h2>
      <span class="badge purple">Official Exam Patterns</span>
    </div>
    <div class="grid">
      ${EXAM_BLUEPRINTS.map(bp => `
        <div class="card">
          <div><span class="badge">${bp.exam}</span> <span class="badge purple">${bp.totalQuestions} Qs</span></div>
          <h3>${bp.name}</h3>
          <div class="meta">
            <span>Duration: ${bp.durationMin} min</span>
            <span>Marks: +${bp.marksPerQ} / -${bp.negativeMark}</span>
          </div>
          <div style="font-size:12px;color:#475569;">
            <strong>Sections:</strong> ${bp.sections.map(s => `${s.name} (${s.count})`).join(", ")}
          </div>
          <div class="btn-row">
            <button class="btn btn-primary" onclick="launchFullMock('${bp.id}', 'strict')">Strict Exam Mode</button>
            <button class="btn btn-outline" onclick="launchFullMock('${bp.id}', 'practice')">Practice Mode</button>
          </div>
        </div>
      `).join("")}
    </div>
  `;
}

// Assembles a playable full-length demo mock from available banks (Step 2 connects live AI chunked generation)
function launchFullMock(blueprintId, mode) {
  const bp = EXAM_BLUEPRINTS.find(b => b.id === blueprintId);
  const pool = [...DAILY_SETS, ...PYQ_SETS].flatMap(s => s.questions);
  const assembled = [];

  // Pull sample questions mapped into official sections (demo scales to pool size until Step 2 AI bank is added)
  bp.sections.forEach((sec, sIdx) => {
    for (let i = 0; i < 2; i++) {
      const base = pool[(sIdx * 2 + i) % pool.length];
      assembled.push({ ...base, section: sec.name });
    }
  });

  const mockSet = {
    id: `mock-${bp.id}`,
    title: `${bp.name} — Full Mock (${mode === "strict" ? "Exam Mode" : "Practice Mode"})`,
    exam: bp.exam,
    durationMin: bp.durationMin,
    marksPerQ: bp.marksPerQ,
    negativeMark: bp.negativeMark,
    questions: assembled
  };

  startExam(mockSet, mode);
}

// ================= TAB 3: CUSTOM MAKER =================
function renderCustomTab() {
  const el = document.getElementById("tab-custom");
  el.innerHTML = `
    <div class="section-header">
      <h2>Custom Exam &amp; Topic MCQ Maker</h2>
      <span class="badge">Step 2 adds live Gemini AI</span>
    </div>
    <div class="card" style="margin-bottom:16px;">
      <div class="form-grid">
        <div class="field">
          <label>Target Exam</label>
          <select id="cm-exam">
            <option>WBPSC (WBCS / Clerkship)</option>
            <option>SSC (CGL / CHSL / MTS)</option>
            <option>Railway (RRB NTPC / Group D)</option>
            <option>WB Primary TET</option>
            <option>General / Custom</option>
          </select>
        </div>
        <div class="field">
          <label>Subject / Topic</label>
          <input id="cm-topic" type="text" placeholder="e.g., Indian Constitution Articles 12-35" />
        </div>
        <div class="field">
          <label>Question Count</label>
          <select id="cm-count">
            <option value="10">10 Questions</option>
            <option value="25">25 Questions</option>
            <option value="50">50 Questions</option>
            <option value="100">100 Questions</option>
          </select>
        </div>
        <div class="field">
          <label>Negative Marking</label>
          <select id="cm-neg">
            <option value="0.25">-0.25 (WBPSC)</option>
            <option value="0.5">-0.50 (SSC)</option>
            <option value="0.33">-0.33 (Rail)</option>
            <option value="0">0 (WB TET / None)</option>
          </select>
        </div>
      </div>
      <div class="field" style="margin-top:8px;">
        <label>Or Paste Custom PYQ / MCQ JSON Array (Instant Import)</label>
        <textarea id="cm-json" rows="4" placeholder='Optional: Paste JSON array of questions to save directly into your library...'></textarea>
      </div>
      <div class="btn-row">
        <button class="btn btn-primary" onclick="handleCustomCreate()">Create &amp; Save Set</button>
      </div>
    </div>

    ${state.customSets.length ? `
      <h3 style="margin-bottom:10px;">Your Saved Custom Sets (${state.customSets.length})</h3>
      <div class="grid">
        ${state.customSets.map(s => `
          <div class="card">
            <h3>${s.title}</h3>
            <div class="meta"><span>${s.exam}</span><span>${s.questions.length} Qs</span><span>-${s.negativeMark}</span></div>
            <div class="btn-row">
              <button class="btn btn-primary" onclick="startExamById('${s.id}', 'strict')">Start Mock</button>
              <button class="btn btn-outline" onclick="openStudyMode('${s.id}')">View</button>
            </div>
          </div>
        `).join("")}
      </div>
    ` : ""}
  `;
}

function handleCustomCreate() {
  const exam = document.getElementById("cm-exam").value;
  const topic = document.getElementById("cm-topic").value.trim() || "Mixed Practice";
  const neg = parseFloat(document.getElementById("cm-neg").value);
  const rawJson = document.getElementById("cm-json").value.trim();

  let questions = [];
  if (rawJson) {
    try {
      questions = JSON.parse(rawJson);
      if (!Array.isArray(questions) || !questions.length) throw new Error("Empty array");
    } catch (err) {
      alert("Invalid JSON format. Please check your JSON array.");
      return;
    }
  } else {
    // Offline sample fallback until Step 2 wires Gemini API
    questions = [...DAILY_SETS[0].questions, ...DAILY_SETS[1].questions];
  }

  const newSet = {
    id: `custom-${Date.now()}`,
    type: "custom",
    exam,
    subject: topic,
    title: `${exam} — ${topic}`,
    durationMin: Math.max(10, Math.round(questions.length * 1)),
    marksPerQ: 1,
    negativeMark: neg,
    questions
  };

  state.customSets.unshift(newSet);
  localStorage.setItem("exammcq_custom_sets", JSON.stringify(state.customSets));
  renderAllTabs();
  alert("Custom set saved! You can now attempt it as a Mock Test or export it in Export Studio.");
}

// ================= TAB 4: PYQ LIBRARY =================
function renderPyqTab() {
  const el = document.getElementById("tab-pyq");
  el.innerHTML = `
    <div class="section-header">
      <h2>Previous Year Question Papers (PYQ) with Solutions</h2>
      <span class="badge amber">Solved Archive</span>
    </div>
    <div class="grid">
      ${PYQ_SETS.map(s => `
        <div class="card">
          <div><span class="badge">${s.exam}</span> <span class="badge amber">${s.year}</span></div>
          <h3>${s.title}</h3>
          <div class="meta">
            <span>${s.questions.length} Solved Qs</span>
            <span>Negative: -${s.negativeMark}</span>
          </div>
          <div class="btn-row">
            <button class="btn btn-primary" onclick="startExamById('${s.id}', 'strict')">Attempt as Mock</button>
            <button class="btn btn-success" onclick="openStudyMode('${s.id}')">Study with Solutions</button>
          </div>
        </div>
      `).join("")}
    </div>
  `;
}

// ================= TAB 5: EXPORT STUDIO =================
function renderExportTab() {
  const sets = getAllSets();
  const el = document.getElementById("tab-export");
  el.innerHTML = `
    <div class="section-header">
      <h2>Creator Export Studio (PDF &amp; Clean TXT)</h2>
      <span class="badge green">Bengali-Safe Unicode</span>
    </div>
    <div class="card">
      <div class="form-grid">
        <div class="field">
          <label>Select Question Set</label>
          <select id="exp-set">
            ${sets.map(s => `<option value="${s.id}">[${s.exam}] ${s.title} (${s.questions.length} Qs)</option>`).join("")}
          </select>
        </div>
        <div class="field">
          <label>Export Language</label>
          <select id="exp-lang">
            <option value="bilingual">Bilingual (English + বাংলা)</option>
            <option value="bn">Bengali Only (বাংলা)</option>
            <option value="en">English Only</option>
          </select>
        </div>
        <div class="field">
          <label>Answer Key Style</label>
          <select id="exp-ans">
            <option value="separate">Separate Answer Key + Explanations (Best for PDF)</option>
            <option value="inline">Inline Answer &amp; Explanation below each Q</option>
            <option value="none">Question Paper Only (No Answers)</option>
          </select>
        </div>
      </div>
      <div class="btn-row" style="margin-top:14px;">
        <button class="btn btn-primary" onclick="runExport('pdf')">Print / Save Bengali-Safe PDF</button>
        <button class="btn btn-success" onclick="runExport('txt')">Download Clean .TXT File</button>
      </div>
    </div>
  `;
}

function runExport(format) {
  const setId = document.getElementById("exp-set").value;
  const lang = document.getElementById("exp-lang").value;
  const ansMode = document.getElementById("exp-ans").value;
  const setObj = getAllSets().find(s => s.id === setId);
  if (!setObj) return;

  const includeAnswers = ansMode !== "none";
  const separateKey = ansMode === "separate";

  if (format === "txt") {
    exportToTxt(setObj, lang, includeAnswers);
  } else {
    exportToPdf(setObj, lang, includeAnswers, separateKey);
  }
}

// ================= CBT EXAM ENGINE =================
function startExamById(id, mode = "strict") {
  const setObj = getAllSets().find(s => s.id === id);
  if (setObj) startExam(setObj, mode);
}

function startExam(setObj, mode) {
  closeOverlays();
  document.getElementById("main-content").classList.add("hidden");
  document.getElementById("exam-view").classList.remove("hidden");

  const sections = [...new Set(setObj.questions.map(q => q.section || "General"))];
  state.activeExam = {
    set: setObj,
    mode,
    sections,
    idx: 0,
    paused: false,
    secondsLeft: setObj.durationMin * 60,
    answers: Array(setObj.questions.length).fill(null),
    status: Array(setObj.questions.length).fill("not-visited")
  };
  state.activeExam.status[0] = "not-answered";

  state.timerId = setInterval(() => {
    if (!state.activeExam || state.activeExam.paused) return;
    state.activeExam.secondsLeft--;
    updateTimerUI();
    if (state.activeExam.secondsLeft <= 0) {
      submitExam(true);
    }
  }, 1000);

  renderExamQuestion();
}

function updateTimerUI() {
  const el = document.getElementById("cbt-timer");
  if (!el || !state.activeExam) return;
  const s = Math.max(0, state.activeExam.secondsLeft);
  const mm = String(Math.floor(s / 60)).padStart(2, "0");
  const ss = String(s % 60).padStart(2, "0");
  el.textContent = `${mm}:${ss}`;
}

function renderExamQuestion() {
  const ex = state.activeExam;
  const q = ex.set.questions[ex.idx];
  const letters = ["A", "B", "C", "D"];
  const curSection = q.section || "General";
  const examView = document.getElementById("exam-view");

  examView.innerHTML = `
    <div class="exam-header">
      <div>
        <strong>${ex.set.title}</strong>
        <div class="meta">Marks: +${ex.set.marksPerQ} / -${ex.set.negativeMark} • Question ${ex.idx + 1} of ${ex.set.questions.length}</div>
      </div>
      <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;">
        <div class="timer-box" id="cbt-timer">--:--</div>
        ${ex.mode === "practice" ? `<button class="btn btn-outline" onclick="togglePause()">${ex.paused ? "Resume" : "Pause"}</button>` : ""}
        <button class="btn btn-danger" onclick="submitExam(false)">Submit Test</button>
      </div>
    </div>

    <div class="exam-sections">
      ${ex.sections.map(sec => `
        <button class="sec-pill ${sec === curSection ? "active" : ""}" onclick="jumpToSection('${sec.replace(/'/g, "\\'")}')">${sec}</button>
      `).join("")}
    </div>

    <div class="cbt-layout">
      <div class="q-box">
        <span class="badge">${curSection}</span>
        <div class="q-text">Q${ex.idx + 1}. ${renderText(q.q_en, q.q_bn)}</div>
        <div class="option-list">
          ${[0, 1, 2, 3].map(k => `
            <button class="option-item ${ex.answers[ex.idx] === k ? "selected" : ""}" onclick="selectOption(${k})">
              <span class="opt-key">${letters[k]})</span>
              <span>${renderInline(q.options_en?.[k], q.options_bn?.[k])}</span>
            </button>
          `).join("")}
        </div>
        <div class="btn-row" style="margin-top:18px;justify-content:space-between;">
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            <button class="btn btn-outline" onclick="clearResponse()">Clear</button>
            <button class="btn btn-purple" onclick="markForReview()">Mark for Review &amp; Next</button>
          </div>
          <div style="display:flex;gap:8px;">
            <button class="btn btn-outline" onclick="goQuestion(${ex.idx - 1})" ${ex.idx === 0 ? "disabled" : ""}>Previous</button>
            <button class="btn btn-primary" onclick="goQuestion(${ex.idx + 1})">Save &amp; Next</button>
          </div>
        </div>
      </div>

      <div class="palette-card">
        <strong>Question Palette</strong>
        <div class="palette-grid">
          ${ex.set.questions.map((_, i) => `
            <button class="pal-btn st-${ex.status[i]} ${i === ex.idx ? "st-current" : ""}" onclick="goQuestion(${i})">${i + 1}</button>
          `).join("")}
        </div>
        <div class="legend">
          <div><span class="dot" style="background:#4ade80;"></span>Answered</div>
          <div><span class="dot" style="background:#f87171;"></span>Not Answered</div>
          <div><span class="dot" style="background:#a855f7;"></span>Review</div>
          <div><span class="dot" style="background:#cbd5e1;"></span>Not Visited</div>
        </div>
      </div>
    </div>
  `;
  updateTimerUI();
}

function selectOption(k) {
  const ex = state.activeExam;
  ex.answers[ex.idx] = k;
  ex.status[ex.idx] = "answered";
  renderExamQuestion();
}

function clearResponse() {
  const ex = state.activeExam;
  ex.answers[ex.idx] = null;
  ex.status[ex.idx] = "not-answered";
  renderExamQuestion();
}

function markForReview() {
  const ex = state.activeExam;
  ex.status[ex.idx] = "review";
  goQuestion((ex.idx + 1) % ex.set.questions.length);
}

function goQuestion(targetIdx) {
  const ex = state.activeExam;
  if (targetIdx < 0 || targetIdx >= ex.set.questions.length) return;
  ex.idx = targetIdx;
  if (ex.status[ex.idx] === "not-visited") ex.status[ex.idx] = "not-answered";
  renderExamQuestion();
}

function jumpToSection(secName) {
  const idx = state.activeExam.set.questions.findIndex(q => (q.section || "General") === secName);
  if (idx !== -1) goQuestion(idx);
}

function togglePause() {
  state.activeExam.paused = !state.activeExam.paused;
  renderExamQuestion();
}

function submitExam(auto) {
  if (!auto && !confirm("Submit this test and view your scorecard?")) return;
  clearInterval(state.timerId);

  const ex = state.activeExam;
  const qs = ex.set.questions;
  let correct = 0, wrong = 0, skipped = 0;
  const secStats = {};

  qs.forEach((q, i) => {
    const sec = q.section || "General";
    if (!secStats[sec]) secStats[sec] = { total: 0, correct: 0, wrong: 0, skipped: 0 };
    secStats[sec].total++;

    if (ex.answers[i] === null) {
      skipped++; secStats[sec].skipped++;
    } else if (ex.answers[i] === q.answer) {
      correct++; secStats[sec].correct++;
    } else {
      wrong++; secStats[sec].wrong++;
    }
  });

  const posMarks = correct * ex.set.marksPerQ;
  const negDeducted = wrong * ex.set.negativeMark;
  const netScore = (posMarks - negDeducted).toFixed(2);
  const accuracy = correct + wrong ? Math.round((correct / (correct + wrong)) * 100) : 0;

  document.getElementById("exam-view").classList.add("hidden");
  const resView = document.getElementById("result-view");
  resView.classList.remove("hidden");

  const letters = ["A", "B", "C", "D"];
  resView.innerHTML = `
    <div class="card" style="margin-bottom:16px;">
      <div class="section-header" style="margin-bottom:4px;">
        <h2>Scorecard — ${ex.set.title}</h2>
        <button class="btn btn-outline" onclick="closeOverlays()">Back to Dashboard</button>
      </div>
      <div class="grid" style="grid-template-columns:repeat(auto-fit,minmax(150px,1fr));">
        <div class="card"><strong>Net Score</strong><div style="font-size:24px;color:var(--primary);font-weight:700;">${netScore} / ${qs.length * ex.set.marksPerQ}</div></div>
        <div class="card"><strong>Correct</strong><div style="font-size:24px;color:var(--green);font-weight:700;">${correct}</div></div>
        <div class="card"><strong>Wrong (-${negDeducted.toFixed(2)})</strong><div style="font-size:24px;color:var(--red);font-weight:700;">${wrong}</div></div>
        <div class="card"><strong>Accuracy</strong><div style="font-size:24px;font-weight:700;">${accuracy}%</div></div>
      </div>

      <h3 style="margin-top:14px;">Section-Wise Breakdown</h3>
      <table>
        <thead><tr><th>Section</th><th>Total</th><th>Correct</th><th>Wrong</th><th>Skipped</th></tr></thead>
        <tbody>
          ${Object.entries(secStats).map(([sec, st]) => `
            <tr><td>${sec}</td><td>${st.total}</td><td>${st.correct}</td><td>${st.wrong}</td><td>${st.skipped}</td></tr>
          `).join("")}
        </tbody>
      </table>
    </div>

    <div class="card">
      <h3>Detailed Solution Review</h3>
      ${qs.map((q, i) => {
        const userAns = ex.answers[i];
        const statusTag = userAns === null ? `<span class="badge">Skipped</span>`
          : userAns === q.answer ? `<span class="badge green">Correct</span>`
          : `<span class="badge" style="background:#fee2e2;color:#991b1b;">Wrong (You picked ${letters[userAns]})</span>`;
        return `
          <div style="border-bottom:1px solid var(--border);padding:14px 0;">
            <div>${statusTag}</div>
            <div class="q-text" style="margin:6px 0;">Q${i + 1}. ${renderText(q.q_en, q.q_bn)}</div>
            <div><strong>Correct Answer:</strong> ${letters[q.answer]}) ${renderInline(q.options_en?.[q.answer], q.options_bn?.[q.answer])}</div>
            <div class="exp-box">${renderText(q.exp_en, q.exp_bn)}</div>
          </div>`;
      }).join("")}
    </div>
  `;
}

// ================= STUDY / PYQ SOLUTION MODE =================
function openStudyMode(id) {
  const setObj = getAllSets().find(s => s.id === id);
  if (!setObj) return;
  closeOverlays();
  document.getElementById("main-content").classList.add("hidden");
  const view = document.getElementById("study-view");
  view.classList.remove("hidden");
  const letters = ["A", "B", "C", "D"];

  view.innerHTML = `
    <div class="card">
      <div class="section-header">
        <div>
          <h2>${setObj.title}</h2>
          <div class="meta">${setObj.exam} • ${setObj.questions.length} Solved Questions</div>
        </div>
        <div class="btn-row">
          <button class="btn btn-primary" onclick="startExamById('${setObj.id}', 'strict')">Attempt as Mock</button>
          <button class="btn btn-outline" onclick="closeOverlays()">Back</button>
        </div>
      </div>
      ${setObj.questions.map((q, i) => `
        <div style="border-bottom:1px solid var(--border);padding:14px 0;">
          <div class="q-text">Q${i + 1}. ${renderText(q.q_en, q.q_bn)}</div>
          <div style="margin-left:12px;">
            ${[0, 1, 2, 3].map(k => `
              <div style="${k === q.answer ? "color:var(--green);font-weight:700;" : ""}">
                ${letters[k]}) ${renderInline(q.options_en?.[k], q.options_bn?.[k])}
              </div>
            `).join("")}
          </div>
          <div class="exp-box"><strong>Explanation:</strong> ${renderText(q.exp_en, q.exp_bn)}</div>
        </div>
      `).join("")}
    </div>
  `;
}

// Initial Render
function renderAllTabs() {
  renderDailyTab();
  renderFullMockTab();
  renderCustomTab();
  renderPyqTab();
  renderExportTab();
}
renderAllTabs();
