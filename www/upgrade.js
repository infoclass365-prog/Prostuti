(function () {
  // === CONFIGURATION ===
  const PROSTUTI_PAY = {
    upiId: "9002299380@slc",
    payeeName: "Prostuti Exam App",
    whatsappNumber: "917602326667",
    secretSalt: "PROSTUTI-2027-SECRET-99", // <-- Keep this identical in admin-keygen.html
    trialDays: 15,
    freeTabs: ["daily", "ca"],
    plans: [
      { id: "sprint3m", name: "3-Month Exam Sprint", bn: "৩ মাসের প্যাক", price: 99, badge: "Starter", days: 90 },
      { id: "annual1y", name: "1-Year Annual Pass", bn: "১ বছরের ফুল প্যাক", price: 249, badge: "Best Value", days: 365 },
      { id: "coaching50", name: "Coaching Batch (50 Seats)", bn: "কোচিং সেন্টার প্যাক", price: 2499, badge: "B2B", days: 365 }
    ]
  };

  let selectedPlan = PROSTUTI_PAY.plans[1];

  function getDeviceId() {
    let id = localStorage.getItem("prostuti_device_id");
    if (!id) {
      id = "PR-" + Math.random().toString(36).substring(2, 6).toUpperCase() + "-" + Date.now().toString(36).slice(-4).toUpperCase();
      localStorage.setItem("prostuti_device_id", id);
    }
    return id;
  }

  async function computeSig(deviceId, expiryStr) {
    const raw = `${deviceId}|${expiryStr}|${PROSTUTI_PAY.secretSalt}`;
    const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(raw));
    const hex = Array.from(new Uint8Array(buf)).map(b => b.toString(16).padStart(2, "0")).join("").toUpperCase();
    return hex.slice(0, 8);
  }

  function getTrialStart() {
    let start = Number(localStorage.getItem("prostuti_trial_start"));
    if (!start || Number.isNaN(start)) {
      start = Date.now();
      localStorage.setItem("prostuti_trial_start", String(start));
    }
    return start;
  }

  function isPro() {
    const key = localStorage.getItem("prostuti_pro_key");
    const exp = Number(localStorage.getItem("prostuti_pro_expiry") || 0);
    if (!key || !exp) return false;
    return Date.now() <= exp;
  }

  function getTrialDaysLeft() {
    const elapsedMs = Date.now() - getTrialStart();
    const elapsedDays = Math.floor(elapsedMs / (1000 * 60 * 60 * 24));
    return Math.max(0, PROSTUTI_PAY.trialDays - elapsedDays);
  }

  function isSoftLocked() {
    return !isPro() && getTrialDaysLeft() <= 0;
  }

  function injectStyles() {
    if (document.getElementById("prostuti-upgrade-css")) return;
    const style = document.createElement("style");
    style.id = "prostuti-upgrade-css";
    style.textContent = `
      #pu-overlay { position:fixed; inset:0; background:rgba(2,6,23,.82); backdrop-filter:blur(4px); z-index:9999; display:none; align-items:center; justify-content:center; padding:14px; font-family:system-ui,-apple-system,sans-serif; }
      #pu-overlay.open { display:flex; }
      #pu-card { background:#0f172a; color:#f8fafc; width:100%; max-width:420px; max-height:92vh; overflow-y:auto; border:1px solid #334155; border-radius:18px; padding:18px; box-shadow:0 20px 50px rgba(0,0,0,.5); }
      .pu-head { display:flex; justify-content:space-between; align-items:center; margin-bottom:10px; }
      .pu-title { font-size:18px; font-weight:700; margin:0; }
      .pu-close { background:#1e293b; color:#cbd5e1; border:none; border-radius:8px; width:30px; height:30px; cursor:pointer; font-size:16px; }
      .pu-sub { font-size:12px; color:#94a3b8; margin:0 0 12px; }
      .pu-plans { display:grid; gap:8px; margin-bottom:14px; }
      .pu-plan { background:#1e293b; border:2px solid #334155; border-radius:12px; padding:10px 12px; cursor:pointer; display:flex; justify-content:space-between; align-items:center; }
      .pu-plan.active { border-color:#6366f1; background:#1e1b4b; }
      .pu-badge { font-size:10px; background:#4f46e5; color:#fff; padding:2px 7px; border-radius:99px; margin-left:6px; }
      .pu-price { font-size:18px; font-weight:800; color:#34d399; }
      .pu-box { background:#020617; border:1px solid #1e293b; border-radius:12px; padding:12px; margin-bottom:12px; font-size:12px; }
      .pu-upi-row { display:flex; justify-content:space-between; align-items:center; gap:8px; margin-top:6px; }
      .pu-code { font-family:monospace; color:#a5b4fc; font-size:13px; word-break:break-all; }
      .pu-btn { width:100%; border:none; border-radius:10px; padding:11px; font-size:13px; font-weight:700; cursor:pointer; margin-top:8px; display:block; text-align:center; text-decoration:none; }
      .pu-btn-upi { background:#4f46e5; color:#fff; }
      .pu-btn-wa { background:#16a34a; color:#fff; }
      .pu-btn-copy { background:#334155; color:#fff; border:none; border-radius:8px; padding:6px 10px; font-size:11px; cursor:pointer; }
      .pu-key-row { display:flex; gap:6px; margin-top:8px; }
      .pu-input { flex:1; background:#0f172a; border:1px solid #334155; color:#fff; border-radius:8px; padding:8px 10px; font-size:12px; }
      .pu-btn-act { background:#f59e0b; color:#0f172a; border:none; border-radius:8px; padding:8px 12px; font-size:12px; font-weight:700; cursor:pointer; }
      #pu-fab { position:fixed; right:14px; bottom:14px; z-index:9990; background:linear-gradient(135deg,#4f46e5,#7c3aed); color:#fff; border:none; border-radius:99px; padding:10px 16px; font-size:12px; font-weight:700; box-shadow:0 8px 24px rgba(79,70,229,.45); cursor:pointer; }
      .pu-locked-tab { opacity:0.78; }
    `;
    document.head.appendChild(style);
  }

  function buildModal() {
    if (document.getElementById("pu-overlay")) return;
    const div = document.createElement("div");
    div.id = "pu-overlay";
    div.innerHTML = `
      <div id="pu-card">
        <div class="pu-head">
          <h3 class="pu-title">Unlock Prostuti Pro</h3>
          <button class="pu-close" onclick="window.ProstutiUpgrade.close()">✕</button>
        </div>
        <p class="pu-sub">100% Ad-Free • Full Mock Tests, Solved PYQs & Mistakes Review (WBPSC, WBCS, WB Police, SSC, TET)</p>

        <div id="pu-plans" class="pu-plans"></div>

        <div class="pu-box">
          <div style="color:#94a3b8;">Step 1: Pay via UPI (PhonePe / GPay / Paytm)</div>
          <div class="pu-upi-row">
            <span class="pu-code" id="pu-upi-text">${PROSTUTI_PAY.upiId}</span>
            <button class="pu-btn-copy" onclick="window.ProstutiUpgrade.copyUpi()">Copy UPI</button>
          </div>
          <a id="pu-upi-link" class="pu-btn pu-btn-upi" href="#">Pay ₹249 via UPI App</a>
        </div>

        <div class="pu-box">
          <div style="color:#94a3b8;">Step 2: Send payment screenshot on WhatsApp to get your instant Activation Key</div>
          <div style="margin-top:4px;font-size:11px;color:#64748b;">Device ID: <strong style="color:#e2e8f0;">${getDeviceId()}</strong></div>
          <a id="pu-wa-link" class="pu-btn pu-btn-wa" target="_blank" href="#">Send Screenshot on WhatsApp</a>
        </div>

        <div class="pu-box">
          <div style="color:#94a3b8;">Already have an Activation Key?</div>
          <div class="pu-key-row">
            <input id="pu-key-input" class="pu-input" placeholder="PR-20271231-A1B2C3D4" />
            <button class="pu-btn-act" onclick="window.ProstutiUpgrade.activate()">Activate</button>
          </div>
          <div id="pu-msg" style="margin-top:6px;font-size:11px;"></div>
        </div>
      </div>
    `;
    document.body.appendChild(div);

    if (!isPro()) {
      const fab = document.createElement("button");
      fab.id = "pu-fab";
      const daysLeft = getTrialDaysLeft();
      fab.textContent = daysLeft > 0 ? `★ Trial: ${daysLeft}d left` : "🔒 Upgrade Pro (₹99)";
      fab.onclick = () => window.ProstutiUpgrade.open();
      document.body.appendChild(fab);
    }
    renderPlans();
  }

  function applySoftLock() {
    const nav = document.getElementById("main-tabs");
    if (!nav) return;

    if (isSoftLocked()) {
      nav.querySelectorAll("button[data-tab]").forEach(btn => {
        const tabId = btn.getAttribute("data-tab");
        if (!PROSTUTI_PAY.freeTabs.includes(tabId) && !btn.dataset.puLocked) {
          btn.dataset.puLocked = "1";
          btn.classList.add("pu-locked-tab");
          btn.textContent = "🔒 " + btn.textContent;
        }
      });
    }

    nav.addEventListener("click", (e) => {
      if (!isSoftLocked()) return;
      const btn = e.target.closest("button[data-tab]");
      if (!btn) return;
      const tabId = btn.getAttribute("data-tab");
      if (!PROSTUTI_PAY.freeTabs.includes(tabId)) {
        e.preventDefault();
        e.stopImmediatePropagation();
        window.ProstutiUpgrade.open(
          "Your 15-day free trial has ended. Daily Sets & Current Affairs remain free—upgrade to unlock this section!"
        );
      }
    }, true);
  }

  function renderPlans() {
    const wrap = document.getElementById("pu-plans");
    wrap.innerHTML = PROSTUTI_PAY.plans.map(p => `
      <div class="pu-plan ${p.id === selectedPlan.id ? "active" : ""}" onclick="window.ProstutiUpgrade.select('${p.id}')">
        <div>
          <div style="font-size:13px;font-weight:700;">${p.name} <span class="pu-badge">${p.badge}</span></div>
          <div style="font-size:11px;color:#94a3b8;">${p.bn}</div>
        </div>
        <div class="pu-price">₹${p.price}</div>
      </div>
    `).join("");

    const upiUrl = `upi://pay?pa=${encodeURIComponent(PROSTUTI_PAY.upiId)}&pn=${encodeURIComponent(PROSTUTI_PAY.payeeName)}&am=${selectedPlan.price}&cu=INR&tn=${encodeURIComponent("Prostuti " + selectedPlan.name)}`;
    const upiLink = document.getElementById("pu-upi-link");
    upiLink.href = upiUrl;
    upiLink.textContent = `Pay ₹${selectedPlan.price} via UPI App`;

    const waText = `Hello! I want to activate Prostuti Pro.\nPlan: ${selectedPlan.name} (₹${selectedPlan.price})\nDevice ID: ${getDeviceId()}\n(Attaching UPI payment screenshot)`;
    document.getElementById("pu-wa-link").href = `https://wa.me/${PROSTUTI_PAY.whatsappNumber}?text=${encodeURIComponent(waText)}`;
  }

  window.ProstutiUpgrade = {
    isPro,
    getTrialDaysLeft,
    open(reason) {
      injectStyles();
      buildModal();
      const msg = document.getElementById("pu-msg");
      if (reason && msg) { msg.style.color = "#fbbf24"; msg.textContent = reason; }
      document.getElementById("pu-overlay").classList.add("open");
    },
    close() {
      const el = document.getElementById("pu-overlay");
      if (el) el.classList.remove("open");
    },
    select(planId) {
      const found = PROSTUTI_PAY.plans.find(p => p.id === planId);
      if (found) { selectedPlan = found; renderPlans(); }
    },
    copyUpi() {
      navigator.clipboard?.writeText(PROSTUTI_PAY.upiId);
      alert("UPI ID copied: " + PROSTUTI_PAY.upiId);
    },
    async activate() {
      const raw = (document.getElementById("pu-key-input").value || "").trim().toUpperCase();
      const msg = document.getElementById("pu-msg");
      const parts = raw.split("-");
      if (parts.length !== 3 || parts[0] !== "PR" || !/^\d{8}$/.test(parts[1])) {
        msg.style.color = "#fb7185";
        msg.textContent = "Invalid key format. Expected: PR-YYYYMMDD-XXXXXXXX";
        return;
      }

      const expiryStr = parts[1];
      const providedSig = parts[2];
      const expectedSig = await computeSig(getDeviceId(), expiryStr);

      if (providedSig !== expectedSig) {
        msg.style.color = "#fb7185";
        msg.textContent = "Key does not match this Device ID. Check with support.";
        return;
      }

      const y = Number(expiryStr.slice(0, 4));
      const m = Number(expiryStr.slice(4, 6)) - 1;
      const d = Number(expiryStr.slice(6, 8));
      const expTs = new Date(y, m, d, 23, 59, 59).getTime();

      if (Date.now() > expTs) {
        msg.style.color = "#fb7185";
        msg.textContent = "This activation key has already expired.";
        return;
      }

      localStorage.setItem("prostuti_pro_key", raw);
      localStorage.setItem("prostuti_pro_expiry", String(expTs));
      msg.style.color = "#34d399";
      msg.textContent = `Pro Activated until ${expiryStr.slice(6,8)}/${expiryStr.slice(4,6)}/${expiryStr.slice(0,4)}! Reloading...`;
      setTimeout(() => location.reload(), 900);
    }
  };

  document.addEventListener("DOMContentLoaded", () => {
    getTrialStart();
    injectStyles();
    buildModal();
    applySoftLock();
  });
})();
