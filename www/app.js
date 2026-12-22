// ================= AI KEY SETTINGS =================
document.getElementById("open-ai-settings").addEventListener("click", () => {
  const currentKey = AI_CONFIG.getKey();
  const currentModel = AI_CONFIG.getModel();
  const newKey = prompt(
    `Enter your Gemini API Key (saved locally in this browser only).\nCurrent model: ${currentModel}`,
    currentKey
  );
  if (newKey !== null) {
    AI_CONFIG.setKey(newKey);
    const modelChoice = prompt(
      "Choose free-tier model:\n1 = gemini-3.8-flash (Recommended)\n2 = gemini-3.5-flash-lite (Fastest / higher quota)\n3 = gemini-4-hydrogen",
      currentModel === "gemini-3.5-flash-lite" ? "2" : currentModel === "gemini-4-hydrogen" ? "3" : "1"
    );
    if (modelChoice === "2") AI_CONFIG.setModel("gemini-3.5-flash-lite");
    else if (modelChoice === "3") AI_CONFIG.setModel("gemini-4-hydrogen");
    else AI_CONFIG.setModel("gemini-3.8-flash");
    alert(`Saved! Active model: ${AI_CONFIG.getModel()}`);
  }
});

// ================= TAB 2: FULL-LENGTH MOCK TEST (UPGRADED) =================
function renderFullMockTab() {
  const el = document.getElementById("tab-fullmock");
  el.innerHTML = `
    <div class="section-header">
      <h2>Full-Length Mock Test Simulator (CBT)</h2>
      <span class="badge purple">Live AI Chunked Assembly</span>
    </div>
    <div id="fm-status" class="card hidden" style="margin-bottom:16px;border-color:var(--primary);background:#eff6ff;">
      <strong id="fm-status-text">Generating Full Mock Test...</strong>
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
            <button class="btn btn-primary" onclick="generateAndLaunchFullMock('${bp.id}', 1, 'strict')">AI Full (${bp.totalQuestions} Qs)</button>
            <button class="btn btn-success" onclick="generateAndLaunchFullMock('${bp.id}', 0.25, 'strict')">AI Mini (${Math.round(bp.totalQuestions * 0.25)} Qs)</button>
            <button class="btn btn-outline" onclick="launchFullMockDemo('${bp.id}', 'practice')">Quick Demo</button>
          </div>
        </div>
      `).join("")}
    </div>
  `;
}

async function generateAndLaunchFullMock(blueprintId, scaleFactor, mode) {
  const bp = EXAM_BLUEPRINTS.find(b => b.id === blueprintId);
  if (!bp) return;

  const statusBox = document.getElementById("fm-status");
  const statusText = document.getElementById("fm-status-text");
  statusBox.classList.remove("hidden");

  try {
    const questions = await generateFullLengthMockAI(bp, scaleFactor, msg => {
      statusText.textContent = msg;
    });

    const label = scaleFactor === 1 ? "Full Mock" : "Mini Mock";
    const newSet = {
      id: `ai-mock-${bp.id}-${Date.now()}`,
      type: "custom",
      exam: bp.exam,
      subject: label,
      title: `${bp.name} — AI ${label} (${questions.length} Qs)`,
      durationMin: Math.max(15, Math.round(bp.durationMin * scaleFactor)),
      marksPerQ: bp.marksPerQ,
      negativeMark: bp.negativeMark,
      questions
    };

    state.customSets.unshift(newSet);
    localStorage.setItem("exammcq_custom_sets", JSON.stringify(state.customSets));
    statusBox.classList.add("hidden");
    renderAllTabs();
    startExam(newSet, mode);
  } catch (err) {
    statusBox.classList.add("hidden");
    alert(err.message);
  }
}

function launchFullMockDemo(blueprintId, mode) {
  const bp = EXAM_BLUEPRINTS.find(b => b.id === blueprintId);
  const pool = [...DAILY_SETS, ...PYQ_SETS].flatMap(s => s.questions);
  const assembled = [];
  bp.sections.forEach((sec, sIdx) => {
    for (let i = 0; i < 2; i++) {
      assembled.push({ ...pool[(sIdx * 2 + i) % pool.length], section: sec.name });
    }
  });
  startExam({
    id: `demo-${bp.id}`,
    title: `${bp.name} — Quick Demo`,
    exam: bp.exam,
    durationMin: bp.durationMin,
    marksPerQ: bp.marksPerQ,
    negativeMark: bp.negativeMark,
    questions: assembled
  }, mode);
}

// ================= TAB 3: CUSTOM MAKER (UPGRADED WITH LIVE AI) =================
function renderCustomTab() {
  const el = document.getElementById("tab-custom");
  el.innerHTML = `
    <div class="section-header">
      <h2>Custom Exam &amp; Topic MCQ Maker</h2>
      <span class="badge green">Live Gemini AI (${AI_CONFIG.getModel()})</span>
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
            <option value="20">20 Questions</option>
            <option value="50">50 Questions (Chunked)</option>
            <option value="100">100 Questions (Chunked)</option>
          </select>
        </div>
        <div class="field">
          <label>Difficulty</label>
          <select id="cm-diff">
            <option value="Exam-Level">Exam-Level</option>
            <option value="Easy">Easy</option>
            <option value="Moderate">Moderate</option>
            <option value="Hard">Hard / Conceptual</option>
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
        <label>Optional: Paste Study Notes (AI will make MCQs from your text)</label>
        <textarea id="cm-notes" rows="3" placeholder="Paste any paragraph, syllabus, or current affairs notes..."></textarea>
      </div>
      <div class="field" style="margin-top:8px;">
        <label>Or Paste Custom PYQ / MCQ JSON Array (Instant Offline Import)</label>
        <textarea id="cm-json" rows="2" placeholder="Optional: Paste JSON array to import without using AI..."></textarea>
      </div>
      <div id="cm-progress" class="hidden" style="color:var(--primary);font-weight:600;font-size:14px;"></div>
      <div class="btn-row">
        <button class="btn btn-primary" id="cm-gen-btn" onclick="handleCustomCreate()">Generate with Gemini AI</button>
      </div>
    </div>

    ${state.customSets.length ? `
      <h3 style="margin-bottom:10px;">Your Saved AI &amp; Custom Sets (${state.customSets.length})</h3>
      <div class="grid">
        ${state.customSets.map(s => `
          <div class="card">
            <h3>${s.title}</h3>
            <div class="meta"><span>${s.exam}</span><span>${s.questions.length} Qs</span><span>-${s.negativeMark}</span></div>
            <div class="btn-row">
              <button class="btn btn-primary" onclick="startExamById('${s.id}', 'strict')">Start Mock</button>
              <button class="btn btn-outline" onclick="openStudyMode('${s.id}')">Study</button>
            </div>
          </div>
        `).join("")}
      </div>
    ` : ""}
  `;
}

async function handleCustomCreate() {
  const exam = document.getElementById("cm-exam").value;
  const topic = document.getElementById("cm-topic").value.trim() || "Mixed General Studies";
  const count = parseInt(document.getElementById("cm-count").value, 10);
  const difficulty = document.getElementById("cm-diff").value;
  const neg = parseFloat(document.getElementById("cm-neg").value);
  const notes = document.getElementById("cm-notes").value.trim();
  const rawJson = document.getElementById("cm-json").value.trim();
  const prog = document.getElementById("cm-progress");
  const btn = document.getElementById("cm-gen-btn");

  let questions = [];
  if (rawJson) {
    try {
      questions = JSON.parse(rawJson);
      if (!Array.isArray(questions) || !questions.length) throw new Error("Empty array");
    } catch (err) {
      alert("Invalid JSON format.");
      return;
    }
  } else {
    btn.disabled = true;
    prog.classList.remove("hidden");
    prog.textContent = "Contacting Gemini AI...";
    try {
      questions = await generateCustomMcqSet({
        exam, topic, count, difficulty, notes,
        onProgress: msg => { prog.textContent = msg; }
      });
    } catch (err) {
      alert(err.message);
      btn.disabled = false;
      prog.classList.add("hidden");
      return;
    }
    btn.disabled = false;
    prog.classList.add("hidden");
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
  alert(`Generated ${questions.length} bilingual MCQs! You can now take the mock test or export PDF/TXT.`);
}
