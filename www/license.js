// Prostuti 15-Day Free Trial + Device-Locked Permanent Token System
// Works across Android (APK/AAB), Windows (EXE/MSI/APPX), and Web (PWA)
const LICENSE_CONFIG = {
  WHATSAPP_NUMBER: "917602326667",
  WHATSAPP_DISPLAY: "+91 7602326667",
  TRIAL_DAYS: 15,
  PRICE_TEXT: "₹199 (One-Time Lifetime Access)", // Change price anytime
  LICENSE_SECRET: "PROSTUTI_INFOCLASS365_PRIVATE_SALT_2026" // Must match prostuti-keygen.html
};

const LIC_KEYS = {
  DEVICE_ID: "prostuti_device_id_v1",
  TRIAL_START: "prostuti_trial_start_v1",
  TOKEN: "prostuti_permanent_token_v1"
};

function detectPlatformName() {
  if (window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform()) {
    return "Android App (APK/AAB)";
  }
  if (/Electron/i.test(navigator.userAgent)) {
    return "Windows Desktop (EXE/MSI/Store)";
  }
  if (window.matchMedia && window.matchMedia("(display-mode: standalone)").matches) {
    return "Installed Web App (PWA)";
  }
  return "Web Browser";
}

// Pure-JS deterministic hash (works offline on file://, APK, Electron, and HTTPS)
function computeTokenForDevice(deviceId, secret) {
  const input = `${deviceId.trim().toUpperCase()}::${secret}::PERMANENT`;
  let h1 = 0xdeadbeef ^ input.length;
  let h2 = 0x41c6ce57 ^ input.length;
  let h3 = 0x811c9dc5;

  for (let i = 0; i < input.length; i++) {
    const ch = input.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
    h3 = Math.imul(h3 ^ ch, 16777619);
  }

  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  h3 = Math.imul(h3 ^ (h3 >>> 15), 2246822507) ^ Math.imul(h1 ^ (h2 >>> 11), 3266489909);

  const p1 = (h1 >>> 0).toString(36).toUpperCase().padStart(4, "0").slice(-4);
  const p2 = (h2 >>> 0).toString(36).toUpperCase().padStart(4, "0").slice(-4);
  const p3 = (h3 >>> 0).toString(36).toUpperCase().padStart(4, "0").slice(-4);
  return `PRST-${p1}-${p2}-${p3}`;
}

function getOrCreateDeviceId() {
  let id = localStorage.getItem(LIC_KEYS.DEVICE_ID);
  if (!id) {
    const r1 = Math.floor(1000 + Math.random() * 9000).toString(16).toUpperCase().slice(0, 4);
    const r2 = Math.floor(10000 + Math.random() * 50000).toString(16).toUpperCase().slice(0, 4);
    id = `PRST-${r1}-${r2}`;
    localStorage.setItem(LIC_KEYS.DEVICE_ID, id);
  }
  return id;
}

function getTrialStartMs() {
  let ts = parseInt(localStorage.getItem(LIC_KEYS.TRIAL_START) || "0", 10);
  if (!ts || isNaN(ts)) {
    ts = Date.now();
    localStorage.setItem(LIC_KEYS.TRIAL_START, String(ts));
  }
  return ts;
}

function getLicenseStatus() {
  const deviceId = getOrCreateDeviceId();
  const savedToken = (localStorage.getItem(LIC_KEYS.TOKEN) || "").trim().toUpperCase();
  const expectedToken = computeTokenForDevice(deviceId, LICENSE_CONFIG.LICENSE_SECRET);

  if (savedToken && savedToken === expectedToken) {
    return { active: true, permanent: true, daysLeft: Infinity, deviceId };
  }

  const startMs = getTrialStartMs();
  const elapsedDays = (Date.now() - startMs) / (1000 * 60 * 60 * 24);
  const daysLeft = Math.max(0, Math.ceil(LICENSE_CONFIG.TRIAL_DAYS - elapsedDays));

  return {
    active: daysLeft > 0,
    permanent: false,
    daysLeft,
    deviceId
  };
}

function getWhatsAppBuyUrl(deviceId) {
  const platform = detectPlatformName();
  const msg =
    `Hello, I want to activate permanent lifetime access for Prostuti (প্রস্তুতি).\n` +
    `Platform: ${platform}\n` +
    `My Device ID: ${deviceId}\n` +
    `Please share payment details to get my Activation Token.`;
  return `https://wa.me/${LICENSE_CONFIG.WHATSAPP_NUMBER}?text=${encodeURIComponent(msg)}`;
}

function showLicenseModal(forceLock = false) {
  const existing = document.getElementById("prostuti-license-overlay");
  if (existing) existing.remove();

  const status = getLicenseStatus();
  const waUrl = getWhatsAppBuyUrl(status.deviceId);

  const overlay = document.createElement("div");
  overlay.id = "prostuti-license-overlay";
  overlay.style.cssText =
    "position:fixed;inset:0;z-index:99999;background:rgba(15,23,42,0.94);" +
    "display:flex;align-items:center;justify-content:center;padding:16px;font-family:Inter,'Noto Sans Bengali',sans-serif;";

  overlay.innerHTML = `
    <div style="background:#ffffff;color:#0f172a;max-width:440px;width:100%;border-radius:16px;padding:22px;box-shadow:0 20px 50px rgba(0,0,0,0.4);">
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;">
        <span style="background:${forceLock ? "#fee2e2" : "#dbeafe"};color:${forceLock ? "#991b1b" : "#1d4ed8"};padding:4px 10px;border-radius:999px;font-size:12px;font-weight:700;">
          ${forceLock ? "15-Day Free Trial Ended" : `Free Trial: ${status.daysLeft} Day(s) Left`}
        </span>
        ${forceLock ? "" : `<button id="lic-close-btn" style="border:none;background:transparent;font-size:20px;cursor:pointer;color:#64748b;">✕</button>`}
      </div>

      <h2 style="margin:6px 0 4px;font-size:20px;">Unlock প্রস্তুতি (Prostuti) Permanently</h2>
      <p style="margin:0 0 14px;font-size:13px;color:#475569;line-height:1.5;">
        ${forceLock
          ? "Your 15-day free trial has expired. Get your permanent Activation Token via WhatsApp to continue using Prostuti."
          : "Upgrade anytime for lifetime offline & online access without interruption."}
        <br/><strong>Price: ${LICENSE_CONFIG.PRICE_TEXT}</strong>
      </p>

      <div style="background:#f8fafc;border:1px solid #cbd5e1;border-radius:10px;padding:10px 12px;margin-bottom:14px;display:flex;justify-content:space-between;align-items:center;gap:8px;">
        <div>
          <div style="font-size:11px;color:#64748b;font-weight:600;">YOUR DEVICE ID</div>
          <div style="font-size:16px;font-weight:700;letter-spacing:1px;color:#0f172a;">${status.deviceId}</div>
        </div>
        <button id="lic-copy-id" style="border:1px solid #cbd5e1;background:#fff;border-radius:8px;padding:6px 10px;font-size:12px;font-weight:600;cursor:pointer;">Copy ID</button>
      </div>

      <a href="${waUrl}" target="_blank" rel="noopener noreferrer"
         style="display:block;text-align:center;background:#16a34a;color:#ffffff;text-decoration:none;font-weight:700;padding:12px;border-radius:10px;margin-bottom:6px;font-size:14px;">
        Get Permanent Token on WhatsApp
      </a>
      <div style="text-align:center;font-size:11px;color:#64748b;margin-bottom:14px;">
        WhatsApp Support: ${LICENSE_CONFIG.WHATSAPP_DISPLAY}
      </div>

      <div style="border-top:1px solid #e2e8f0;padding-top:14px;">
        <label style="display:block;font-size:12px;font-weight:600;color:#334155;margin-bottom:6px;">Already have your Activation Token?</label>
        <input id="lic-token-input" type="text" placeholder="PRST-XXXX-XXXX-XXXX"
               style="width:100%;box-sizing:border-box;padding:10px 12px;border:1px solid #cbd5e1;border-radius:8px;font-size:14px;text-transform:uppercase;letter-spacing:1px;margin-bottom:10px;" />
        <div id="lic-error" style="color:#dc2626;font-size:12px;font-weight:600;margin-bottom:8px;display:none;"></div>
        <button id="lic-activate-btn"
                style="width:100%;background:#2563eb;color:#fff;border:none;padding:11px;border-radius:10px;font-size:14px;font-weight:700;cursor:pointer;">
          Activate Permanent Access
        </button>
      </div>
    </div>
  `;

  document.body.appendChild(overlay);

  const closeBtn = document.getElementById("lic-close-btn");
  if (closeBtn) closeBtn.addEventListener("click", () => overlay.remove());

  document.getElementById("lic-copy-id").addEventListener("click", () => {
    navigator.clipboard?.writeText(status.deviceId).catch(() => {});
    document.getElementById("lic-copy-id").textContent = "Copied!";
  });

  document.getElementById("lic-activate-btn").addEventListener("click", () => {
    const entered = document.getElementById("lic-token-input").value.trim().toUpperCase();
    const expected = computeTokenForDevice(status.deviceId, LICENSE_CONFIG.LICENSE_SECRET);
    const errEl = document.getElementById("lic-error");

    if (entered === expected) {
      localStorage.setItem(LIC_KEYS.TOKEN, entered);
      overlay.remove();
      const bar = document.getElementById("prostuti-trial-bar");
      if (bar) bar.remove();
      alert("Activation Successful! Prostuti is now unlocked permanently on this device.");
    } else {
      errEl.textContent = "Invalid token for this Device ID. Please check or contact us on WhatsApp.";
      errEl.style.display = "block";
    }
  });
}

function initProstutiLicense() {
  const status = getLicenseStatus();
  if (status.permanent) return;

  if (!status.active) {
    showLicenseModal(true);
    return;
  }

  const bar = document.createElement("div");
  bar.id = "prostuti-trial-bar";
  bar.className = "no-print";
  bar.style.cssText =
    "background:#fef3c7;color:#92400e;padding:7px 14px;font-size:13px;font-weight:600;" +
    "display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;border-bottom:1px solid #fcd34d;";
  bar.innerHTML = `
    <span>Free Trial: <strong>${status.daysLeft} day(s) left</strong> • Device ID: <code>${status.deviceId}</code></span>
    <button id="lic-upgrade-btn" style="background:#16a34a;color:#fff;border:none;border-radius:6px;padding:5px 10px;font-size:12px;font-weight:700;cursor:pointer;">
      Unlock Lifetime (WhatsApp)
    </button>
  `;
  document.body.prepend(bar);
  document.getElementById("lic-upgrade-btn").addEventListener("click", () => showLicenseModal(false));
}

window.addEventListener("DOMContentLoaded", initProstutiLicense);
