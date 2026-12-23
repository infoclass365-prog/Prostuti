// Remote & Local Daily Data Sources (checked in priority order)
const DAILY_SOURCES = [
  "https://infoclass365-prog.github.io/Prostuti/www/data",
  "https://infoclass365-prog.github.io/Prostuti/data",
  "https://raw.githubusercontent.com/infoclass365-prog/Prostuti/main/www/data",
  "data"
];
const DAILY_CACHE_KEY = "prostuti_daily_cache_v1";
const BOOKMARKS_KEY = "prostuti_bookmarks_v1";
const MISTAKES_KEY = "prostuti_mistakes_v1";

// Application State
const state = {
  lang: "bilingual",
  customSets: JSON.parse(localStorage.getItem("exammcq_custom_sets") || "[]"),
  customPyqSets: JSON.parse(localStorage.getItem("prostuti_custom_pyq_sets") || "[]"),
  bookmarks: JSON.parse(localStorage.getItem(BOOKMARKS_KEY) || "[]"),
  mistakes: JSON.parse(localStorage.getItem(MISTAKES_KEY) || "[]"),
  activeExam: null,
  lastResultSnapshot: null,
  activeStudySetId: null,
  timerId: null,
  syncStatus: "Checking for today's sets...",
  lastSyncedDate: null
};

// ================= QUESTION BANK & SHUFFLE HELPERS (NO API KEY NEEDED) =================
function shuffleArray(arr) {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function getMasterQuestionPool() {
  const seen = new Set();
  const pool = [];
  const allSources = [...DAILY_SETS, ...PYQ_SETS, ...state.customPyqSets, ...state.customSets];

  allSources.forEach(s => {
    (s.questions || []).forEach(q => {
      const key = getQuestionKey(q);
      if (!seen.has(key)) {
        seen.add(key);
        pool.push({
          ...q,
          _examTag: s.exam || "",
          _subjectTag: s.subject || q.section || "General"
        });
      }
    });
  });
  return pool;
}

function assembleOfflineMockQuestions(blueprint, scaleFactor = 1) {
  const pool = shuffleArray(getMasterQuestionPool());
  if (!pool.length) return [];

  const assembled = [];
  const usedKeys = new Set();

  blueprint.sections.forEach(sec => {
    const targetCount = Math.max(1, Math.round(sec.count * scaleFactor));
    const secLower = sec.name.toLowerCase();

    const matched = pool.filter(q => {
      const k = getQuestionKey(q);
      if (usedKeys.has(k)) return false;
      const text = `${q.section || ""} ${q._subjectTag || ""}`.toLowerCase();
      return text.includes(secLower) || secLower.split(/[\s&,/]+/).some(w => w.length > 3 && text.includes(w));
    });

    const picked = [];
    matched.slice(0, targetCount).forEach(q => {
      usedKeys.add(getQuestionKey(q));
      picked.push({ ...q, section: sec.name });
    });

    if (picked.length < targetCount) {
      for (const q of pool) {
        if (picked.length >= targetCount) break;
        const k = getQuestionKey(q);
        if (!usedKeys.has(k)) {
          usedKeys.add(k);
          picked.push({ ...q, section: sec.name });
        }
      }
    }

    assembled.push(...picked);
  });

  return assembled;
}

function assembleOfflineCustomQuestions(exam, topic, count) {
  const pool = shuffleArray(getMasterQuestionPool());
  if (!pool.length) return [];

  const topicWords = topic.toLowerCase().split(/[\s,&/-]+/).filter(w => w.length > 2);
  const examLower = exam.toLowerCase().split(" ")[0];

  const scored = pool.map(q => {
    const hay = `${q.q_en || ""} ${q.q_bn || ""} ${q.section || ""} ${q._subjectTag || ""} ${q._examTag || ""}`.toLowerCase();
    let score = 0;
    topicWords.forEach(w => { if (hay.includes(w)) score += 3; });
    if (examLower && hay.includes(examLower)) score += 1;
    return { q, score };
  });

  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, Math.min(count, scored.length)).map(item => ({ ...item.q }));
}

// ================= BOOKMARK & MISTAKES HELPERS =================
function getQuestionKey(q) {
  return `${(q.q_en || "").trim().toLowerCase()}|${(q.q_bn || "").trim().toLowerCase()}`.slice(0, 180);
}

function isBookmarked(q) {
  const key = getQuestionKey(q);
  return state.bookmarks.some(item => item._key === key);
}

function saveReviewBanks() {
  localStorage.setItem(BOOKMARKS_KEY, JSON.stringify(state.bookmarks));
  localStorage.setItem(MISTAKES_KEY, JSON.stringify(state.mistakes));
  updateReviewTabBadge();
}

function updateReviewTabBadge() {
  const btn = document.getElementById("tab-btn-review");
  if (!btn) return;
  const total = state.mistakes.length + state.bookmarks.length;
  btn.textContent = total > 0 ? `Review Bank (${total})` : "Review Bank";
}

function toggleBookmarkQuestion(q, sourceLabel = "Saved") {
  const key = getQuestionKey(q);
  const existingIdx = state.bookmarks.findIndex(item => item._key === key);
  if (existingIdx >= 0) {
    state.bookmarks.splice(existingIdx, 1);
  } else {
    state.bookmarks.unshift({
      ...q,
      _key: key,
      _source: sourceLabel,
      _savedAt: getTodayIST()
    });
  }
  saveReviewBanks();
}

function recordMistakeQuestion(q, sourceLabel = "Mock Test") {
  const key = getQuestionKey(q);
  const existingIdx = state.mistakes.findIndex(item => item._key === key);
  if (existingIdx >= 0) {
    state.mistakes[existingIdx]._wrongCount = (state.mistakes[existingIdx]._wrongCount || 1) + 1;
    state.mistakes[existingIdx]._savedAt = getTodayIST();
  } else {
    state.mistakes.unshift({
      ...q,
      _key: key,
      _source: sourceLabel,
      _wrongCount: 1,
      _savedAt: getTodayIST()
    });
  }
}

function removeMistakeByKey(key) {
  state.mistakes = state.mistakes.filter(item => item._key !== key);
}

function getReviewVirtualSets() {
  const list = [];
  if (state.mistakes.length) {
    list.push({
      id: "review-mistakes",
      type: "review",
      exam: "Mistakes Bank",
      subject: "Wrongly Answered Questions",
      title: `Mistakes Review Bank (${state.mistakes.length} Qs)`,
      durationMin: Math.max(5, state.mistakes.length),
      marksPerQ: 1,
      negativeMark: 0,
      questions: state.mistakes
    });
  }
  if (state.bookmarks.length) {
    list.push({
      id: "review-bookmarks",
      type: "review",
      exam: "Bookmarks",
      subject: "Starred Revision Questions",
      title: `Bookmarked Questions (${state.bookmarks.length} Qs)`,
      durationMin: Math.max(5, state.bookmarks.length),
      marksPerQ: 1,
      negativeMark: 0,
      questions: state.bookmarks
    });
  }
  return list;
}

function getAllSets() {
  return [...DAILY_SETS, ...PYQ_SETS, ...state.customPyqSets, ...state.customSets, ...getReviewVirtualSets()];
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
    renderAllTabs();
  });
});

document.getElementById("global-lang").addEventListener("change", e => {
  state.lang = e.target.value;
  renderAllTabs();
  if (state.activeExam) renderExamQuestion();
  if (state.lastResultSnapshot && !document.getElementById("result-view").classList.contains("hidden")) {
    renderResultView();
  }
  if (state.activeStudySetId && !document.getElementById("study-view").classList.contains("hidden")) {
    openStudyMode(state.activeStudySetId);
  }
});

function closeOverlays() {
  clearInterval(state.timerId);
  state.activeExam = null;
  state.activeStudySetId = null;
  document.getElementById("exam-view").classList.add("hidden");
  document.getElementById("result-view").classList.add("hidden");
  document.getElementById("study-view").classList.add("hidden");
  document.getElementById("main-content").classList.remove("hidden");
  renderAllTabs();
}

// ================= TAB 1: DAILY SETS =================
function renderDailyTab() {
  const el = document.getElementById("tab-daily");
  el.innerHTML = `
    <div class="section-header">
      <div>
        <h2>Daily Subject-Wise MCQ Sets</h2>
        <div class="meta" style="margin-top:4px;">Status: ${state.syncStatus}</div>
      </div>
      <div style="display:flex;align-items:center;gap:8px;">
        <span class="badge green">Auto-Updated Daily</span>
        <button class="btn btn-outline" onclick="loadRemoteDailySets(true)">Sync Now</button>
      </div>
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

// ================= TAB 2: DAILY CURRENT AFFAIRS =================
function renderCurrentAffairsTab() {
  const el = document.getElementById("tab-ca");
  if (!el) return;

  const caSets = DAILY_SETS.filter(s =>
    /current affair/i.test(`${s.exam} ${s.subject} ${s.title}`)
  );
  const allCaQs = caSets.flatMap(s => s.questions || []);

  el.innerHTML = `
    <div class="section-header">
      <div>
        <h2>Daily Current Affairs Practice (EN + বাংলা)</h2>
        <div class="meta" style="margin-top:4px;">National, International &amp; West Bengal Updates • ${state.syncStatus}</div>
      </div>
      <div style="display:flex;gap:8px;flex-wrap:wrap;">
        ${allCaQs.length ? `<button class="btn btn-success" onclick="startCombinedCaPractice()">Practice All (${allCaQs.length} Qs)</button>` : ""}
        <button class="btn btn-outline" onclick="loadRemoteDailySets(true)">Sync Today's CA</button>
      </div>
    </div>

    ${caSets.length ? `
      <div class="grid">
        ${caSets.map(s => `
          <div class="card">
            <div><span class="badge green">Current Affairs</span> <span class="badge amber">${s.date || "Daily"}</span></div>
            <h3>${s.title}</h3>
            <div class="meta">
              <span>${s.questions.length} Qs • ${s.durationMin} min</span>
              <span>Negative: -${s.negativeMark}</span>
            </div>
            <div class="btn-row">
              <button class="btn btn-primary" onclick="startExamById('${s.id}', 'practice')">Practice Mode</button>
              <button class="btn btn-outline" onclick="startExamById('${s.id}', 'strict')">Timed Mock</button>
              <button class="btn btn-outline" onclick="openStudyMode('${s.id}')">Study</button>
            </div>
          </div>
        `).join("")}
      </div>
    ` : `
      <div class="card">
        <h3>Today's Current Affairs Set is Ready to Sync</h3>
        <p class="meta">Run the <strong>Daily MCQ Generator</strong> workflow in GitHub Actions once, then tap <strong>Sync Today's CA</strong>.</p>
      </div>
    `}
  `;
}

function startCombinedCaPractice() {
  const caSets = DAILY_SETS.filter(s =>
    /current affair/i.test(`${s.exam} ${s.subject} ${s.title}`)
  );
  const questions = shuffleArray(caSets.flatMap(s => s.questions || []));
  if (!questions.length) return;

  startExam({
    id: `ca-combined-${Date.now()}`,
    type: "custom",
    exam: "Current Affairs",
    subject: "Recent Current Affairs Revision",
    title: `Current Affairs Mega Practice (${questions.length} Qs)`,
    durationMin: Math.max(10, questions.length),
    marksPerQ: 1,
    negativeMark: 0,
    questions
  }, "practice");
}

// ================= TAB 3: ALL EXAMS PRACTICE =================
const ALL_EXAM_CATEGORIES = [
  { id: "wbpsc", name: "WBPSC (WBCS / Clerkship / Food SI)", tag: "WBPSC", neg: 0.25, keywords: ["wbpsc", "wbcs", "history", "polity", "geography", "west bengal", "gk"] },
  { id: "wbp", name: "WB Police & Kolkata Police (Constable / SI)", tag: "WBP / KP", neg: 0.25, keywords: ["history", "gk", "science", "polity", "current affair", "west bengal"] },
  { id: "ssc", name: "SSC (CGL / CHSL / MTS / GD)", tag: "SSC", neg: 0.5, keywords: ["ssc", "science", "polity", "history", "geography", "gk"] },
  { id: "rail", name: "Railway (RRB NTPC / Group D / ALP)", tag: "Railway", neg: 0.33, keywords: ["rail", "science", "physics", "chemistry", "biology", "gk"] },
  { id: "wbtet", name: "WB Primary TET & Upper Primary", tag: "WB TET", neg: 0, keywords: ["tet", "pedagogy", "child", "environmental", "evs"] },
  { id: "banking", name: "Banking (IBPS PO / Clerk / SBI)", tag: "Banking", neg: 0.25, keywords: ["current affair", "economy", "polity", "gk", "general"] },
  { id: "defence", name: "Defence (NDA / CDS / Agniveer)", tag: "Defence", neg: 0.33, keywords: ["history", "geography", "science", "polity", "current affair"] }
];

function renderAllExamsTab() {
  const el = document.getElementById("tab-exams");
  if (!el) return;
  const poolSize = getMasterQuestionPool().length;

  el.innerHTML = `
    <div class="section-header">
      <div>
        <h2>All Exams Practice Hub</h2>
        <div class="meta" style="margin-top:4px;">Instant offline practice sets tailored by exam pattern (${poolSize} Qs in bank)</div>
      </div>
      <span class="badge purple">7 Exam Categories</span>
    </div>
    <div class="grid">
      ${ALL_EXAM_CATEGORIES.map(cat => `
        <div class="card">
          <div><span class="badge">${cat.tag}</span> <span class="badge amber">Neg: -${cat.neg}</span></div>
          <h3>${cat.name}</h3>
          <div class="meta">Bilingual (EN + বাংলা) • Shuffled Practice &amp; Timed Exam</div>
          <div class="btn-row">
            <button class="btn btn-primary" onclick="launchCategoryExam('${cat.id}', 20, 'practice')">Practice (20 Qs)</button>
            <button class="btn btn-success" onclick="launchCategoryExam('${cat.id}', 30, 'strict')">Exam Mode (30 Qs)</button>
          </div>
        </div>
      `).join("")}
    </div>
  `;
}

function launchCategoryExam(catId, count, mode) {
  const cat = ALL_EXAM_CATEGORIES.find(c => c.id === catId);
  if (!cat) return;

  const topicQuery = cat.keywords.join(" ");
  const questions = assembleOfflineCustomQuestions(cat.tag, topicQuery, count);
  if (!questions.length) {
    alert("No questions available yet. Please sync Daily Sets or import a PYQ paper first.");
    return;
  }

  startExam({
    id: `cat-${cat.id}-${Date.now()}`,
    type: "custom",
    exam: cat.tag,
    subject: cat.name,
    title: `${cat.name} — ${mode === "practice" ? "Practice" : "Mock"} (${questions.length} Qs)`,
    durationMin: Math.max(10, Math.round(questions.length * 0.9)),
    marksPerQ: 1,
    negativeMark: mode === "practice" ? 0 : cat.neg,
    questions
  }, mode);
}

// ================= TAB 4: FULL-LENGTH MOCK TEST =================
function renderFullMockTab() {
  const el = document.getElementById("tab-fullmock");
  const poolSize = getMasterQuestionPool().length;

  el.innerHTML = `
    <div class="section-header">
      <h2>Full-Length Mock Test Simulator (CBT)</h2>
      <span class="badge green">Instant Offline • ${poolSize} Qs Ready</span>
    </div>
    <div class="grid">
      ${EXAM_BLUEPRINTS.map(bp => `
        <div class="card">
          <div><span class="badge">${bp.exam}</span> <span class="badge purple">${bp.totalQuestions} Qs Pattern</span></div>
          <h3>${bp.name}</h3>
          <div class="meta">
            <span>Duration: ${bp.durationMin} min</span>
            <span>Marks: +${bp.marksPerQ} / -${bp.negativeMark}</span>
          </div>
          <div style="font-size:12px;color:#475569;">
            <strong>Sections:</strong> ${bp.sections.map(s => `${s.name} (${s.count})`).join(", ")}
          </div>
          <div class="btn-row">
            <button class="btn btn-primary" onclick="launchFullMock('${bp.id}', 1, 'strict')">Start Full Mock</button>
            <button class="btn btn-success" onclick="launchFullMock('${bp.id}', 0.25, 'strict')">Start Mini Mock</button>
            <button class="btn btn-outline" onclick="launchFullMock('${bp.id}', 0.25, 'practice')">Practice Mode</button>
          </div>
        </div>
      `).join("")}
    </div>
  `;
}

function launchFullMock(blueprintId, scaleFactor, mode) {
  const bp = EXAM_BLUEPRINTS.find(b => b.id === blueprintId);
  if (!bp) return;

  const questions = assembleOfflineMockQuestions(bp, scaleFactor);
  if (!questions.length) {
    alert("No questions available yet. Please sync Daily Sets or import a PYQ paper first.");
    return;
  }

  const label = scaleFactor === 1 ? "Full Mock" : "Mini Mock";
  const newSet = {
    id: `mock-${bp.id}-${Date.now()}`,
    type: "custom",
    exam: bp.exam,
    subject: label,
    title: `${bp.name} — ${label} (${questions.length} Qs)`,
    durationMin: Math.max(10, Math.round(questions.length * 0.9)),
    marksPerQ: bp.marksPerQ,
    negativeMark: bp.negativeMark,
    questions
  };

  startExam(newSet, mode);
}

// ================= TAB 5: CUSTOM MAKER =================
function renderCustomTab() {
  const el = document.getElementById("tab-custom");
  const poolSize = getMasterQuestionPool().length;

  el.innerHTML = `
    <div class="section-header">
      <h2>Custom Exam &amp; Topic Test Maker</h2>
      <span class="badge green">Instant Offline • ${poolSize} Qs Bank</span>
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
          <label>Subject / Topic Keyword</label>
          <input id="cm-topic" type="text" placeholder="e.g., History, Science, Polity, Pedagogy" />
        </div>
        <div class="field">
          <label>Question Count</label>
          <select id="cm-count">
            <option value="10">10 Questions</option>
            <option value="20">20 Questions</option>
            <option value="30">30 Questions</option>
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
        <label>Optional: Paste Custom MCQ JSON Array (Instant Offline Import)</label>
        <textarea id="cm-json" rows="2" placeholder="Leave blank to auto-build from Prostuti's question bank, or paste a JSON array..."></textarea>
      </div>
      <div class="btn-row">
        <button class="btn btn-primary" onclick="handleCustomCreate()">Create Custom Mock Test</button>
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
              <button class="btn btn-outline" onclick="openStudyMode('${s.id}')">Study</button>
              <button class="btn btn-outline" style="color:var(--red);" onclick="deleteCustomSet('${s.id}')">Delete</button>
            </div>
          </div>
        `).join("")}
      </div>
    ` : ""}
  `;
}

function handleCustomCreate() {
  const exam = document.getElementById("cm-exam").value;
  const topic = document.getElementById("cm-topic").value.trim() || "Mixed General Studies";
  const count = parseInt(document.getElementById("cm-count").value, 10);
  const neg = parseFloat(document.getElementById("cm-neg").value);
  const rawJson = document.getElementById("cm-json").value.trim();

  let questions = [];
  if (rawJson) {
    try {
      questions = JSON.parse(rawJson);
      if (!Array.isArray(questions) || !questions.length) throw new Error("Empty array");
    } catch {
      alert("Invalid JSON format.");
      return;
    }
  } else {
    questions = assembleOfflineCustomQuestions(exam, topic, count);
    if (!questions.length) {
      alert("No questions available yet. Please sync Daily Sets or import a PYQ paper first.");
      return;
    }
  }

  const newSet = {
    id: `custom-${Date.now()}`,
    type: "custom",
    exam,
    subject: topic,
    title: `${exam} — ${topic}`,
    durationMin: Math.max(10, Math.round(questions.length * 0.9)),
    marksPerQ: 1,
    negativeMark: neg,
    questions
  };

  state.customSets.unshift(newSet);
  localStorage.setItem("exammcq_custom_sets", JSON.stringify(state.customSets));
  renderAllTabs();
  startExam(newSet, "strict");
}

function deleteCustomSet(id) {
  if (!confirm("Delete this custom set?")) return;
  state.customSets = state.customSets.filter(s => s.id !== id);
  localStorage.setItem("exammcq_custom_sets", JSON.stringify(state.customSets));
  renderAllTabs();
}

// ================= TAB 6: PYQ LIBRARY + BULK IMPORTER =================
function renderPyqTab() {
  const el = document.getElementById("tab-pyq");
  const allPyqs = [...state.customPyqSets, ...PYQ_SETS];

  el.innerHTML = `
    <div class="section-header">
      <h2>Previous Year Question Papers (PYQ) with Solutions</h2>
      <span class="badge amber">Solved Archive (${allPyqs.length})</span>
    </div>

    <div class="card" style="margin-bottom:18px;border-color:#cbd5e1;">
      <div class="section-header" style="margin-bottom:4px;">
        <h3>Bulk PYQ Text Importer (Offline)</h3>
        <button class="btn btn-outline" onclick="loadPyqSampleText()" style="padding:5px 10px;font-size:12px;">Load Sample Format</button>
      </div>
      <div class="form-grid">
        <div class="field">
          <label>Exam</label>
          <select id="pyq-imp-exam">
            <option value="WBPSC">WBPSC (WBCS / Clerkship / Misc)</option>
            <option value="SSC">SSC (CGL / CHSL / MTS / GD)</option>
            <option value="Rail">Railway (RRB NTPC / Group D)</option>
            <option value="WB TET">WB Primary TET</option>
            <option value="Other">Other Competitive Exam</option>
          </select>
        </div>
        <div class="field">
          <label>Year</label>
          <input id="pyq-imp-year" type="number" value="2024" min="2000" max="2030" />
        </div>
        <div class="field">
          <label>Paper Title</label>
          <input id="pyq-imp-title" type="text" placeholder="e.g., WBCS Prelims 2024 Shift 1" />
        </div>
        <div class="field">
          <label>Negative Marking</label>
          <select id="pyq-imp-neg">
            <option value="0.25">-0.25 (WBPSC)</option>
            <option value="0.5">-0.50 (SSC)</option>
            <option value="0.33">-0.33 (Rail)</option>
            <option value="0">0 (WB TET / None)</option>
          </select>
        </div>
      </div>
      <div class="field" style="margin-top:8px;">
        <label>Paste Previous Year Paper Text (English or Bengali)</label>
        <textarea id="pyq-imp-text" rows="5" placeholder="1. Question text...&#10;A) Option 1&#10;B) Option 2&#10;C) Option 3&#10;D) Option 4&#10;Answer: B&#10;Explanation: ..."></textarea>
      </div>
      <div class="btn-row">
        <button class="btn btn-primary" onclick="handlePyqImport()">Import Paper (Instant Offline)</button>
      </div>
    </div>

    <div class="grid">
      ${allPyqs.map(s => `
        <div class="card">
          <div>
            <span class="badge">${s.exam}</span>
            <span class="badge amber">${s.year || "PYQ"}</span>
            ${s.isUserImported ? `<span class="badge green">Imported</span>` : ""}
          </div>
          <h3>${s.title}</h3>
          <div class="meta">
            <span>${s.questions.length} Solved Qs</span>
            <span>${s.durationMin} min • Negative: -${s.negativeMark}</span>
          </div>
          <div class="btn-row">
            <button class="btn btn-primary" onclick="startExamById('${s.id}', 'strict')">Attempt as Mock</button>
            <button class="btn btn-success" onclick="openStudyMode('${s.id}')">Study</button>
            <button class="btn btn-outline" onclick="exportPyqJsonById('${s.id}')">.JSON</button>
            ${s.isUserImported ? `<button class="btn btn-outline" style="color:var(--red);" onclick="deleteImportedPyq('${s.id}')">Delete</button>` : ""}
          </div>
        </div>
      `).join("")}
    </div>
  `;
}

function loadPyqSampleText() {
  document.getElementById("pyq-imp-text").value = PYQ_SAMPLE_TEXT;
  if (!document.getElementById("pyq-imp-title").value.trim()) {
    document.getElementById("pyq-imp-title").value = "WBPSC Sample Imported Paper";
  }
}

function handlePyqImport() {
  const exam = document.getElementById("pyq-imp-exam").value;
  const year = parseInt(document.getElementById("pyq-imp-year").value, 10) || new Date().getFullYear();
  const title = document.getElementById("pyq-imp-title").value.trim() || `${exam} ${year} Previous Year Paper`;
  const neg = parseFloat(document.getElementById("pyq-imp-neg").value);
  const rawText = document.getElementById("pyq-imp-text").value.trim();

  if (!rawText) {
    alert("Please paste question paper text first.");
    return;
  }

  try {
    const questions = parsePyqTextOffline(rawText, `${exam} PYQ`);
    const newPyq = {
      id: `pyq-imp-${Date.now()}`,
      type: "pyq",
      isUserImported: true,
      year,
      exam,
      subject: `${exam} ${year} Solved`,
      title,
      durationMin: Math.max(10, Math.round(questions.length * 0.9)),
      marksPerQ: 1,
      negativeMark: neg,
      questions
    };

    state.customPyqSets.unshift(newPyq);
    localStorage.setItem("prostuti_custom_pyq_sets", JSON.stringify(state.customPyqSets));
    renderAllTabs();
    alert(`Imported ${questions.length} solved PYQ questions! Ready for Mock Test, Study Mode, and PDF/TXT Export.`);
  } catch (err) {
    alert(err.message);
  }
}

function exportPyqJsonById(id) {
  const setObj = getAllSets().find(s => s.id === id);
  if (setObj) downloadPyqJson(setObj);
}

function deleteImportedPyq(id) {
  if (!confirm("Delete this imported PYQ paper from this device?")) return;
  state.customPyqSets = state.customPyqSets.filter(s => s.id !== id);
  localStorage.setItem("prostuti_custom_pyq_sets", JSON.stringify(state.customPyqSets));
  renderAllTabs();
}

// ================= TAB 7: REVIEW BANK (MISTAKES + BOOKMARKS) =================
function renderReviewTab() {
  const el = document.getElementById("tab-review");
  const letters = ["A", "B", "C", "D"];

  el.innerHTML = `
    <div class="section-header">
      <h2>Mistakes Review Bank &amp; Bookmarks</h2>
      <span class="badge purple">Smart Weak-Area Revision</span>
    </div>

    <div class="grid" style="margin-bottom:18px;">
      <div class="card" style="border-color:#fca5a5;">
        <div><span class="badge" style="background:#fee2e2;color:#991b1b;">Auto-Collected Mistakes</span></div>
        <h3>Mistakes Review Bank (${state.mistakes.length} Qs)</h3>
        <div class="meta">Wrong answers from any mock test are saved here automatically. Answer them correctly in Re-Practice to clear them!</div>
        <div class="btn-row">
          <button class="btn btn-danger" onclick="startExamById('review-mistakes', 'practice')" ${state.mistakes.length ? "" : "disabled"}>Re-Practice Mistakes</button>
          <button class="btn btn-outline" onclick="openStudyMode('review-mistakes')" ${state.mistakes.length ? "" : "disabled"}>Study Solutions</button>
          ${state.mistakes.length ? `<button class="btn btn-outline" onclick="clearAllMistakes()">Clear All</button>` : ""}
        </div>
      </div>

      <div class="card" style="border-color:#fcd34d;">
        <div><span class="badge amber">Starred Questions</span></div>
        <h3>Bookmarked Questions (${state.bookmarks.length} Qs)</h3>
        <div class="meta">Tap the ★ Bookmark button during any mock test, scorecard, or study view to save important questions here.</div>
        <div class="btn-row">
          <button class="btn btn-primary" onclick="startExamById('review-bookmarks', 'practice')" ${state.bookmarks.length ? "" : "disabled"}>Practice Bookmarks</button>
          <button class="btn btn-outline" onclick="openStudyMode('review-bookmarks')" ${state.bookmarks.length ? "" : "disabled"}>Study All</button>
          ${state.bookmarks.length ? `<button class="btn btn-outline" onclick="clearAllBookmarks()">Clear All</button>` : ""}
        </div>
      </div>
    </div>

    ${state.mistakes.length ? `
      <div class="card" style="margin-bottom:16px;">
        <h3>Recent Mistakes (${state.mistakes.length})</h3>
        ${state.mistakes.slice(0, 15).map((q, idx) => `
          <div style="border-bottom:1px solid var(--border);padding:12px 0;">
            <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;">
              <div>
                <span class="badge">${q.section || "General"}</span>
                <span class="badge" style="background:#fee2e2;color:#991b1b;">Missed ${q._wrongCount || 1}x</span>
              </div>
              <button class="btn btn-outline" style="padding:4px 9px;font-size:12px;" onclick="removeMistakeIndex(${idx})">Mark Mastered ✓</button>
            </div>
            <div class="q-text" style="margin:6px 0;">${renderText(q.q_en, q.q_bn)}</div>
            <div style="font-size:13px;color:var(--green);"><strong>Answer:</strong> ${letters[q.answer]}) ${renderInline(q.options_en?.[q.answer], q.options_bn?.[q.answer])}</div>
          </div>
        `).join("")}
      </div>
    ` : ""}

    ${state.bookmarks.length ? `
      <div class="card">
        <h3>Saved Bookmarks (${state.bookmarks.length})</h3>
        ${state.bookmarks.slice(0, 15).map((q, idx) => `
          <div style="border-bottom:1px solid var(--border);padding:12px 0;">
            <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;">
              <span class="badge amber">★ ${q.section || "General"}</span>
              <button class="btn btn-outline" style="padding:4px 9px;font-size:12px;color:var(--red);" onclick="removeBookmarkIndex(${idx})">Remove</button>
            </div>
            <div class="q-text" style="margin:6px 0;">${renderText(q.q_en, q.q_bn)}</div>
            <div style="font-size:13px;color:var(--green);"><strong>Answer:</strong> ${letters[q.answer]}) ${renderInline(q.options_en?.[q.answer], q.options_bn?.[q.answer])}</div>
          </div>
        `).join("")}
      </div>
    ` : ""}
  `;
}

function removeMistakeIndex(idx) {
  state.mistakes.splice(idx, 1);
  saveReviewBanks();
  renderAllTabs();
}

function removeBookmarkIndex(idx) {
  state.bookmarks.splice(idx, 1);
  saveReviewBanks();
  renderAllTabs();
}

function clearAllMistakes() {
  if (!confirm("Clear all questions from your Mistakes Review Bank?")) return;
  state.mistakes = [];
  saveReviewBanks();
  renderAllTabs();
}

function clearAllBookmarks() {
  if (!confirm("Remove all bookmarked questions?")) return;
  state.bookmarks = [];
  saveReviewBanks();
  renderAllTabs();
}

// ================= TAB 8: EXPORT STUDIO =================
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
  if (setObj && setObj.questions.length) {
    startExam({ ...setObj, questions: setObj.questions.map(q => ({ ...q })) }, mode);
  }
}

function startExam(setObj, mode) {
  clearInterval(state.timerId);
  state.activeStudySetId = null;
  document.getElementById("result-view").classList.add("hidden");
  document.getElementById("study-view").classList.add("hidden");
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
  const bookmarked = isBookmarked(q);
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
        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;">
          <span class="badge">${curSection}</span>
          <button class="btn btn-outline" style="padding:5px 10px;font-size:12px;${bookmarked ? "background:#fef3c7;border-color:#f59e0b;color:#92400e;" : ""}" onclick="toggleBookmarkCurrentExamQ()">
            ${bookmarked ? "★ Bookmarked" : "☆ Bookmark"}
          </button>
        </div>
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

function toggleBookmarkCurrentExamQ() {
  const ex = state.activeExam;
  if (!ex) return;
  toggleBookmarkQuestion(ex.set.questions[ex.idx], ex.set.title);
  renderExamQuestion();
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
  const isMistakePractice = ex.set.id === "review-mistakes";
  let correct = 0, wrong = 0, skipped = 0, masteredCount = 0;
  const secStats = {};

  qs.forEach((q, i) => {
    const sec = q.section || "General";
    if (!secStats[sec]) secStats[sec] = { total: 0, correct: 0, wrong: 0, skipped: 0 };
    secStats[sec].total++;

    if (ex.answers[i] === null) {
      skipped++; secStats[sec].skipped++;
    } else if (ex.answers[i] === q.answer) {
      correct++; secStats[sec].correct++;
      if (isMistakePractice) {
        removeMistakeByKey(getQuestionKey(q));
        masteredCount++;
      }
    } else {
      wrong++; secStats[sec].wrong++;
      recordMistakeQuestion(q, ex.set.title);
    }
  });

  saveReviewBanks();

  const posMarks = correct * ex.set.marksPerQ;
  const negDeducted = wrong * ex.set.negativeMark;
  const netScore = (posMarks - negDeducted).toFixed(2);
  const accuracy = correct + wrong ? Math.round((correct / (correct + wrong)) * 100) : 0;
  if (typeof recordTestAttempt === "function") {
    recordTestAttempt({
      set: ex.set,
      correct,
      wrong,
      skipped,
      netScore,
      maxMarks: qs.length * ex.set.marksPerQ,
      accuracy,
      secStats
    });
  }

  state.lastResultSnapshot = {
    set: ex.set,
    answers: [...ex.answers],
    correct,
    wrong,
    skipped,
    masteredCount,
    secStats
  };
  state.activeExam = null;

  document.getElementById("exam-view").classList.add("hidden");
  document.getElementById("result-view").classList.remove("hidden");
  renderResultView();
}

function renderResultView() {
  const snap = state.lastResultSnapshot;
  if (!snap) return;

  const { set, answers, correct, wrong, masteredCount, secStats } = snap;
  const qs = set.questions;
  const posMarks = correct * set.marksPerQ;
  const negDeducted = wrong * set.negativeMark;
  const netScore = (posMarks - negDeducted).toFixed(2);
  const accuracy = correct + wrong ? Math.round((correct / (correct + wrong)) * 100) : 0;
  const letters = ["A", "B", "C", "D"];

  const resView = document.getElementById("result-view");
  resView.innerHTML = `
    <div class="card" style="margin-bottom:16px;">
      <div class="section-header" style="margin-bottom:4px;">
        <h2>Scorecard — ${set.title}</h2>
        <div class="btn-row">
          ${wrong > 0 ? `<button class="btn btn-danger" onclick="startExamById('review-mistakes', 'practice')">Re-Practice Mistakes (${state.mistakes.length})</button>` : ""}
          <button class="btn btn-outline" onclick="closeOverlays()">Back to Dashboard</button>
        </div>
      </div>

      ${wrong > 0 ? `<div class="badge" style="background:#fee2e2;color:#991b1b;align-self:flex-start;">${wrong} wrong question(s) automatically added to your Mistakes Review Bank.</div>` : ""}
      ${masteredCount > 0 ? `<div class="badge green" style="align-self:flex-start;">Mastered ${masteredCount} mistake(s) — cleared from your Mistakes Review Bank!</div>` : ""}

      <div class="grid" style="grid-template-columns:repeat(auto-fit,minmax(150px,1fr));">
        <div class="card"><strong>Net Score</strong><div style="font-size:24px;color:var(--primary);font-weight:700;">${netScore} / ${qs.length * set.marksPerQ}</div></div>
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
        const userAns = answers[i];
        const bookmarked = isBookmarked(q);
        const statusTag = userAns === null ? `<span class="badge">Skipped</span>`
          : userAns === q.answer ? `<span class="badge green">Correct</span>`
          : `<span class="badge" style="background:#fee2e2;color:#991b1b;">Wrong (You picked ${letters[userAns]})</span>`;
        return `
          <div style="border-bottom:1px solid var(--border);padding:14px 0;">
            <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;">
              <div>${statusTag}</div>
              <button class="btn btn-outline" style="padding:4px 9px;font-size:12px;${bookmarked ? "background:#fef3c7;border-color:#f59e0b;color:#92400e;" : ""}" onclick="toggleBookmarkFromResult(${i})">
                ${bookmarked ? "★ Bookmarked" : "☆ Bookmark"}
              </button>
            </div>
            <div class="q-text" style="margin:6px 0;">Q${i + 1}. ${renderText(q.q_en, q.q_bn)}</div>
            <div><strong>Correct Answer:</strong> ${letters[q.answer]}) ${renderInline(q.options_en?.[q.answer], q.options_bn?.[q.answer])}</div>
            <div class="exp-box">${renderText(q.exp_en, q.exp_bn)}</div>
          </div>`;
      }).join("")}
    </div>
  `;
}

function toggleBookmarkFromResult(idx) {
  if (!state.lastResultSnapshot) return;
  const q = state.lastResultSnapshot.set.questions[idx];
  toggleBookmarkQuestion(q, state.lastResultSnapshot.set.title);
  renderResultView();
}

// ================= STUDY / PYQ SOLUTION MODE =================
function openStudyMode(id) {
  const setObj = getAllSets().find(s => s.id === id);
  if (!setObj || !setObj.questions.length) return;
  clearInterval(state.timerId);
  state.activeExam = null;
  state.activeStudySetId = id;

  document.getElementById("main-content").classList.add("hidden");
  document.getElementById("exam-view").classList.add("hidden");
  document.getElementById("result-view").classList.add("hidden");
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
          <button class="btn btn-primary" onclick="startExamById('${setObj.id}', 'practice')">Attempt as Mock</button>
          <button class="btn btn-outline" onclick="closeOverlays()">Back</button>
        </div>
      </div>
      ${setObj.questions.map((q, i) => {
        const bookmarked = isBookmarked(q);
        return `
        <div style="border-bottom:1px solid var(--border);padding:14px 0;">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;">
            <span class="badge">${q.section || "General"}</span>
            <button class="btn btn-outline" style="padding:4px 9px;font-size:12px;${bookmarked ? "background:#fef3c7;border-color:#f59e0b;color:#92400e;" : ""}" onclick="toggleBookmarkFromStudy('${setObj.id}', ${i})">
              ${bookmarked ? "★ Bookmarked" : "☆ Bookmark"}
            </button>
          </div>
          <div class="q-text">Q${i + 1}. ${renderText(q.q_en, q.q_bn)}</div>
          <div style="margin-left:12px;">
            ${[0, 1, 2, 3].map(k => `
              <div style="${k === q.answer ? "color:var(--green);font-weight:700;" : ""}">
                ${letters[k]}) ${renderInline(q.options_en?.[k], q.options_bn?.[k])}
              </div>
            `).join("")}
          </div>
          <div class="exp-box"><strong>Explanation:</strong> ${renderText(q.exp_en, q.exp_bn)}</div>
        </div>`;
      }).join("")}
    </div>
  `;
}

function toggleBookmarkFromStudy(setId, idx) {
  const setObj = getAllSets().find(s => s.id === setId);
  if (!setObj || !setObj.questions[idx]) return;
  toggleBookmarkQuestion(setObj.questions[idx], setObj.title);
  openStudyMode(setId);
}

// ================= OFFLINE CACHE + LIVE GITHUB SYNC =================
function getTodayIST() {
  const now = new Date();
  const istMs = now.getTime() + (now.getTimezoneOffset() * 60000) + (5.5 * 3600000);
  return new Date(istMs).toISOString().slice(0, 10);
}

function loadCachedDailySets() {
  try {
    const cached = JSON.parse(localStorage.getItem(DAILY_CACHE_KEY) || "null");
    if (cached && Array.isArray(cached.sets) && cached.sets.length) {
      DAILY_SETS.length = 0;
      DAILY_SETS.push(...cached.sets);
      state.lastSyncedDate = cached.updated_at || null;
      state.syncStatus = `Cached (${cached.updated_at || "offline ready"})`;
    }
  } catch (err) {
    // Ignore corrupt cache
  }
}

async function fetchJsonWithTimeout(url, timeoutMs = 8000) {
  const controller = new AbortController();
  const id = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, { cache: "no-store", signal: controller.signal });
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  } finally {
    clearTimeout(id);
  }
}

async function loadRemoteDailySets(isManual = false) {
  if (isManual) {
    state.syncStatus = "Syncing latest daily sets...";
    renderDailyTab();
    renderCurrentAffairsTab();
  }

  const bust = `?t=${Date.now()}`;
  for (const baseUrl of DAILY_SOURCES) {
    const idx = await fetchJsonWithTimeout(`${baseUrl}/index.json${bust}`);
    if (!idx || !Array.isArray(idx.daily_dates) || !idx.daily_dates.length) continue;

    const datesToLoad = idx.daily_dates.slice(0, 5);
    const fetchedSets = [];

    for (const d of datesToLoad) {
      const payload = await fetchJsonWithTimeout(`${baseUrl}/daily/${d}.json${bust}`);
      if (payload && Array.isArray(payload.sets)) {
        fetchedSets.push(...payload.sets);
      }
    }

    if (fetchedSets.length) {
      DAILY_SETS.length = 0;
      DAILY_SETS.push(...fetchedSets);
      state.lastSyncedDate = idx.updated_at || datesToLoad[0];

      const isRemote = baseUrl.startsWith("http");
      state.syncStatus = isRemote
        ? `Synced Live (${state.lastSyncedDate})`
        : `Loaded Bundled (${state.lastSyncedDate})`;

      try {
        localStorage.setItem(DAILY_CACHE_KEY, JSON.stringify({
          updated_at: state.lastSyncedDate,
          sets: fetchedSets
        }));
      } catch (e) {
        // Ignore storage quota errors
      }

      renderAllTabs();
      return;
    }
  }

  if (state.lastSyncedDate) {
    state.syncStatus = `Offline — Using Cached Sets (${state.lastSyncedDate})`;
  } else {
    state.syncStatus = "Offline — Using Built-in Sample Sets";
  }
  renderDailyTab();
  renderCurrentAffairsTab();
}

document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "visible" && state.lastSyncedDate !== getTodayIST()) {
    loadRemoteDailySets(false);
  }
});

// ================= INITIAL RENDER =================
function renderAllTabs() {
  updateReviewTabBadge();
  renderDailyTab();
  renderCurrentAffairsTab();
  renderAllExamsTab();
  renderFullMockTab();
  renderCustomTab();
  renderPyqTab();
  renderReviewTab();
  if (typeof renderAnalyticsTab === "function") renderAnalyticsTab();
  renderExportTab();
}

loadCachedDailySets();
renderAllTabs();
loadRemoteDailySets(false);
