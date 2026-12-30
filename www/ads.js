(function () {
  // === ADMOB CONFIGURATION ===
  const ADMOB_CONFIG = {
    useTestAds: false, // Live production ads enabled for Google Play release
    testBannerId: "ca-app-pub-3940256099942544/6300978111",
    prodBannerId: "ca-app-pub-3213136264694731/3017669555"
  };

  function isProUser() {
    return (
      window.ProstutiUpgrade &&
      typeof window.ProstutiUpgrade.isPro === "function" &&
      window.ProstutiUpgrade.isPro()
    );
  }

  async function initAdMob() {
    // Only run inside the native Android app
    const cap = window.Capacitor;
    if (!cap || !cap.isNativePlatform || !cap.isNativePlatform()) return;

    // Never show ads to Pro users
    if (isProUser()) return;

    const AdMob = cap.Plugins && cap.Plugins.AdMob;
    if (!AdMob) return;

    try {
      await AdMob.initialize({
        initializeForTesting: ADMOB_CONFIG.useTestAds
      });

      const adId = ADMOB_CONFIG.useTestAds
        ? ADMOB_CONFIG.testBannerId
        : ADMOB_CONFIG.prodBannerId;

      await AdMob.showBanner({
        adId: adId,
        adSize: "ADAPTIVE_BANNER",
        position: "BOTTOM_CENTER",
        margin: 0,
        isTesting: ADMOB_CONFIG.useTestAds
      });

      // Add bottom spacing so the banner never covers app buttons
      document.body.style.paddingBottom = "62px";
      const fab = document.getElementById("pu-fab");
      if (fab) fab.style.bottom = "66px";
    } catch (err) {
      console.warn("AdMob banner skipped:", err);
    }
  }

  window.ProstutiAds = {
    async hide() {
      try {
        const AdMob = window.Capacitor?.Plugins?.AdMob;
        if (AdMob) await AdMob.removeBanner();
        document.body.style.paddingBottom = "";
        const fab = document.getElementById("pu-fab");
        if (fab) fab.style.bottom = "14px";
      } catch (e) {}
    }
  };

  window.addEventListener("load", () => {
    setTimeout(initAdMob, 800);
  });
})();
