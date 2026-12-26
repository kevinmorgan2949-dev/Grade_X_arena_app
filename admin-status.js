/* GRADE X Admin: live System Status. */
(() => {
  if (!window.supabase) return;
  const URL_BASE = "https://vkojdzbhautxwcujmjiu.supabase.co";
  const db = window.supabase.createClient(URL_BASE,
    "sb_publishable_tbsTO1TPgn5KDoynYC8szQ_w69EiGJc", { auth: { storageKey: "gx-admin-auth" } });

  const limit = promise => Promise.race([promise,
    new Promise((_, reject) => setTimeout(() => reject(new Error("timeout")), 10000))]);

  // Same order as the lines in the System Status card
  const checks = [
    async () => !(await db.rpc("gx_is_admin")).error,
    async () => {
      const r = await fetch(URL_BASE + "/functions/v1/gx-arena", { method: "OPTIONS" });
      return r.status < 500 && r.status !== 404;
    },
    async () => {
      await fetch("https://cdn.onesignal.com/sdks/web/v16/OneSignalSDK.page.js", { mode: "no-cors", cache: "no-store" });
      return true;
    },
    () => new Promise(resolve => {
      const channel = db.channel("status-" + Date.now());
      const done = ok => { db.removeChannel(channel); resolve(ok); };
      channel.subscribe(state => {
        if (state === "SUBSCRIBED") done(true);
        if (state === "CHANNEL_ERROR" || state === "TIMED_OUT") done(false);
      });
    }),
    async () => !(await db.functions.invoke("paid-verify", { body: { action: "list" } })).error
  ];
  const good = ["Online", "Reachable", "Reachable", "Online", "Online"];
  let running = false;

  async function run() {
    const dashboard = document.getElementById("dashboard");
    if (running || dashboard.hidden || document.hidden) return;
    if (!(await db.auth.getSession()).data.session) return;
    running = true;
    const lines = document.querySelectorAll(".status em");
    await Promise.all(checks.map(async (check, i) => {
      lines[i].textContent = "Checking…";
      lines[i].style.color = "";
      const ok = await limit(check()).catch(() => false);
      lines[i].textContent = ok ? good[i] : "Problem";
      lines[i].style.color = ok ? "#2ee68a" : "#ff6b85";
    }));
    running = false;
  }

  db.auth.onAuthStateChange(event => { if (event !== "TOKEN_REFRESHED") setTimeout(run, 1500); });
  addEventListener("hashchange", () => setTimeout(run, 300));
  setInterval(run, 60000);
})();