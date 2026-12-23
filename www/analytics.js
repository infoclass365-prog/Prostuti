// Score History & Performance Analytics (100% Offline, Pure SVG/HTML)
const SCORE_HISTORY_KEY = "prostuti_score_history_v1";

function loadScoreHistory() {
  try {
    return JSON.parse(localStorage.getItem(SCORE_HISTORY_KEY) || "[]");
  } catch {
    return [];
  }
}

function saveScoreHistory(list) {
  localStorage.setItem(SCORE_HISTORY_KEY, JSON.stringify(list));
}

// Called automatically inside submitExam() in app.js
function recordTestAttempt({ set, correct, wrong, skipped, netScore, maxMarks, accuracy, secStats }) {
  const history = loadScoreHistory();
  const now = new Date();
  const istMs = now.getTime() + (now.getTimezoneOffset() * 60000) + (5.5 * 3600000);
  const istDate = new Date(istMs);
  const dateStr = istDate.toISOString().slice(0, 10);
  const timeStr = istDate.toISOString().slice(11, 16);

  history.unshift({
    id: `att-${Date.now()}`,
    date: dateStr,
    time: timeStr,
    title: set.title,
    exam: set.exam || "General",
    total: set.questions.length,
    correct,
    wrong,
    skipped,
    netScore: parseFloat(netScore),
    maxMarks,
    accuracy,
    secStats
  });

  // Keep up to 100 recent attempts
  saveScoreHistory(history.slice(0, 100));
}

function getSubjectAnalytics(history) {
  const map = {};
  history.forEach(att => {
    Object.entries(att.secStats || {}).forEach(([sec, st]) => {
      if (!map[sec]) map[sec] = { section: sec, total: 0, correct: 0, wrong: 0, skipped: 0 };
      map[sec].total += st.total || 0;
      map[sec].correct += st.correct || 0;
      map[sec].wrong += st.wrong || 0;
      map[sec].skipped += st.skipped || 0;
    });
  });

  return Object.values(map)
    .map(s => {
      const attempted = s.correct + s.wrong;
      const accuracy = attempted > 0 ? Math.round((s.correct / attempted) * 100) : 0;
      return { ...s, attempted, accuracy };
    })
    .sort((a, b) => a.accuracy - b.accuracy); // Weakest subjects first
}

function renderAccuracyChartSvg(history) {
  const recent = history.slice(0, 12).reverse();
  if (!recent.length) return "";

  const width = 640;
  const height = 190;
  const padLeft = 36;
  const padBottom = 28;
  const padTop = 18;
  const chartW = width - padLeft - 16;
  const chartH = height - padTop - padBottom;
  const barGap = 8;
  const barW = Math.max(16, Math.floor((chartW - barGap * (recent.length - 1)) / recent.length));

  const bars = recent.map((att, i) => {
    const x = padLeft + i * (barW + barGap);
    const h = Math.round((att.accuracy / 100) * chartH);
    const y = padTop + (chartH - h);
    const fill = att.accuracy >= 75 ? "#16a34a" : att.accuracy >= 50 ? "#2563eb" : "#dc2626";
    const label = att.date.slice(5); // MM-DD

    return `
      <g>
        <rect x="${x}" y="${y}" width="${barW}" height="${Math.max(2, h)}" rx="4" fill="${fill}">
          <title>${att.title} (${att.date}): ${att.accuracy}% accuracy</title>
        </rect>
        <text x="${x + barW / 2}" y="${y - 4}" text-anchor="middle" font-size="10" font-weight="600" fill="#334155">${att.accuracy}%</text>
        <text x="${x + barW / 2}" y="${height - 8}" text-anchor="middle" font-size="10" fill="#64748b">${label}</text>
      </g>`;
  }).join("");

  return `
    <div style="overflow-x:auto;">
      <svg viewBox="0 0 ${width} ${height}" style="width:100%;max-width:680px;height:auto;display:block;">
        <line x1="${padLeft}" y1="${padTop}" x2="${width - 10}" y2="${padTop}" stroke="#e2e8f0" stroke-dasharray="3,3" />
        <line x1="${padLeft}" y1="${padTop + chartH / 2}" x2="${width - 10}" y2="${padTop + chartH / 2}" stroke="#e2e8f0" stroke-dasharray="3,3" />
        <line x1="${padLeft}" y1="${padTop + chartH}" x2="${width - 10}" y2="${padTop + chartH}" stroke="#cbd5e1" />
        <text x="${padLeft - 6}" y="${padTop + 4}" text-anchor="end" font-size="10" fill="#64748b">100%</text>
        <text x="${padLeft - 6}" y="${padTop + chartH / 2 + 4}" text-anchor="end" font-size="10" fill="#64748b">50%</text>
        <text x="${padLeft - 6}" y="${padTop + chartH + 4}" text-anchor="end" font-size="10" fill="#64748b">0%</text>
        ${bars}
      </svg>
    </div>
  `;
}

function renderAnalyticsTab() {
  const el = document.getElementById("tab-analytics");
  if (!el) return;

  const history = loadScoreHistory();

  if (!history.length) {
    el.innerHTML = `
      <div class="section-header">
        <h2>Score History &amp; Performance Analytics</h2>
        <span class="badge purple">Personal Progress Tracker</span>
      </div>
      <div class="card">
        <h3>No Mock Tests Attempted Yet</h3>
        <p class="meta">Complete any Daily Set, PYQ Paper, or Full-Length Mock Test to unlock your accuracy trend chart, subject mastery breakdown, and weak-area detector.</p>
      </div>
    `;
    return;
  }

  const totalTests = history.length;
  const totalQs = history.reduce((sum, a) => sum + (a.total || 0), 0);
  const avgAcc = Math.round(history.reduce((sum, a) => sum + (a.accuracy || 0), 0) / totalTests);
  const bestAcc = Math.max(...history.map(a => a.accuracy || 0));
  const subjects = getSubjectAnalytics(history);
  const weakSubjects = subjects.filter(s => s.attempted > 0 && s.accuracy < 60);

  el.innerHTML = `
    <div class="section-header">
      <h2>Score History &amp; Performance Analytics</h2>
      <div class="btn-row" style="margin-top:0;padding-top:0;">
        <button class="btn btn-outline" onclick="exportScoreHistoryCsv()">Export CSV</button>
        <button class="btn btn-outline" style="color:var(--red);" onclick="clearScoreHistory()">Clear History</button>
      </div>
    </div>

    <!-- Top KPI Cards -->
    <div class="grid" style="grid-template-columns:repeat(auto-fit,minmax(160px,1fr));margin-bottom:16px;">
      <div class="card"><strong>Tests Taken</strong><div style="font-size:26px;font-weight:700;color:var(--primary);">${totalTests}</div></div>
      <div class="card"><strong>Avg Accuracy</strong><div style="font-size:26px;font-weight:700;color:${avgAcc >= 70 ? "var(--green)" : "var(--amber)"};">${avgAcc}%</div></div>
      <div class="card"><strong>Best Accuracy</strong><div style="font-size:26px;font-weight:700;color:var(--green);">${bestAcc}%</div></div>
      <div class="card"><strong>Questions Practiced</strong><div style="font-size:26px;font-weight:700;">${totalQs}</div></div>
    </div>

    <!-- Accuracy Trend Chart -->
    <div class="card" style="margin-bottom:16px;">
      <h3>Accuracy Trend (Last ${Math.min(12, totalTests)} Tests)</h3>
      <div class="meta">Green: 75%+ • Blue: 50–74% • Red: Below 50%</div>
      ${renderAccuracyChartSvg(history)}
    </div>

    <!-- Weak Subjects & Subject Mastery -->
    <div class="card" style="margin-bottom:16px;">
      <div class="section-header" style="margin-bottom:6px;">
        <h3>Subject-Wise Mastery &amp; Weak Areas</h3>
        ${weakSubjects.length
          ? `<span class="badge" style="background:#fee2e2;color:#991b1b;">${weakSubjects.length} Weak Subject(s) Detected</span>`
          : `<span class="badge green">All Subjects Strong!</span>`}
      </div>
      ${subjects.map(s => {
        const isWeak = s.attempted > 0 && s.accuracy < 60;
        const barColor = s.accuracy >= 75 ? "#16a34a" : s.accuracy >= 60 ? "#2563eb" : "#dc2626";
        const safeSec = s.section.replace(/'/g, "\\'");
        return `
          <div style="padding:10px 0;border-bottom:1px solid var(--border);">
            <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:6px;">
              <div>
                <strong>${s.section}</strong>
                <span class="meta" style="display:inline;margin-left:8px;">(${s.correct}✓ / ${s.wrong}✗ / ${s.skipped} skipped)</span>
              </div>
              <div style="display:flex;align-items:center;gap:8px;">
                <strong style="color:${barColor};">${s.accuracy}%</strong>
                ${isWeak ? `<button class="btn btn-primary" style="padding:4px 9px;font-size:12px;" onclick="practiceWeakSubject('${safeSec}')">Practice Weak Topic</button>` : ""}
              </div>
            </div>
            <div style="height:8px;background:#e2e8f0;border-radius:999px;overflow:hidden;">
              <div style="height:100%;width:${s.accuracy}%;background:${barColor};border-radius:999px;"></div>
            </div>
          </div>`;
      }).join("")}
    </div>

    <!-- Past Mock Test History Table -->
    <div class="card">
      <h3>Past Mock Test Log (${totalTests})</h3>
      <div style="overflow-x:auto;">
        <table>
          <thead>
            <tr>
              <th>Date</th>
              <th>Test Title</th>
              <th>Net Score</th>
              <th>Accuracy</th>
              <th>✓ / ✗ / Skip</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            ${history.map(att => `
              <tr>
                <td style="white-space:nowrap;">${att.date}<div style="font-size:11px;color:var(--muted);">${att.time || ""}</div></td>
                <td><strong>${att.title}</strong><div style="font-size:11px;color:var(--muted);">${att.exam}</div></td>
                <td style="white-space:nowrap;"><strong>${att.netScore}</strong> / ${att.maxMarks}</td>
                <td><span class="badge ${att.accuracy >= 70 ? "green" : att.accuracy >= 50 ? "amber" : ""}" style="${att.accuracy < 50 ? "background:#fee2e2;color:#991b1b;" : ""}">${att.accuracy}%</span></td>
                <td style="white-space:nowrap;">${att.correct} / ${att.wrong} / ${att.skipped}</td>
                <td><button class="btn btn-outline" style="padding:3px 8px;font-size:11px;color:var(--red);" onclick="deleteHistoryEntry('${att.id}')">✕</button></td>
              </tr>
            `).join("")}
          </tbody>
        </table>
      </div>
    </div>
  `;
}

// Jump directly to Custom Maker pre-filled with the weak subject
function practiceWeakSubject(subjectName) {
  document.querySelectorAll("#main-tabs .tab").forEach(b => b.classList.remove("active"));
  document.querySelectorAll(".tab-panel").forEach(p => p.classList.remove("active"));
  const customTabBtn = document.querySelector('#main-tabs .tab[data-tab="custom"]');
  if (customTabBtn) customTabBtn.classList.add("active");
  document.getElementById("tab-custom").classList.add("active");

  const topicInput = document.getElementById("cm-topic");
  if (topicInput) {
    topicInput.value = subjectName;
    topicInput.focus();
  }
}

function deleteHistoryEntry(id) {
  const updated = loadScoreHistory().filter(a => a.id !== id);
  saveScoreHistory(updated);
  renderAnalyticsTab();
}

function clearScoreHistory() {
  if (!confirm("Clear all saved mock test score history from this device?")) return;
  saveScoreHistory([]);
  renderAnalyticsTab();
}

function exportScoreHistoryCsv() {
  const history = loadScoreHistory();
  if (!history.length) return;
  const rows = [
    ["Date", "Time", "Exam", "Test Title", "Net Score", "Max Marks", "Accuracy (%)", "Correct", "Wrong", "Skipped"]
  ];
  history.forEach(a => {
    rows.push([
      a.date, a.time || "", `"${(a.exam || "").replace(/"/g, '""')}"`,
      `"${(a.title || "").replace(/"/g, '""')}"`,
      a.netScore, a.maxMarks, a.accuracy, a.correct, a.wrong, a.skipped
    ]);
  });
  const csv = rows.map(r => r.join(",")).join("\n");
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `prostuti-score-history-${getTodayIST()}.csv`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}
