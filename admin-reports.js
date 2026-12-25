/* GRADE X Admin: review reported posts. */
(() => {
  if (!window.supabase) return;
  const db = window.supabase.createClient(
    "https://vkojdzbhautxwcujmjiu.supabase.co",
    "sb_publishable_tbsTO1TPgn5KDoynYC8szQ_w69EiGJc",
    { auth: { storageKey: "gx-admin-auth" } }
  );
  const make = (tag, text, parent) => {
    const el = document.createElement(tag);
    if (text) el.textContent = text;
    parent?.append(el);
    return el;
  };

  async function show() {
    if (location.hash !== "#reports") return;
    const { data, error } = await db.rpc("gx_report_list");
    if (location.hash !== "#reports") return;
    const page = document.getElementById("other");
    page.replaceChildren();
    page.classList.remove("empty");
    if (error) return make("p", error.message, page);
    make("h2", "Open reports (" + data.length + ")", page);
    if (!data.length) make("p", "Nothing to review.", page);
    data.forEach(r => {
      const row = make("div", "", page);
      row.className = "request";
      make("strong", "Post by " + (r.author || "Student"), row);
      make("small", r.reason + " · " + r.reports + " report(s)" + (r.hidden ? " · hidden from others" : ""), row);
      make("p", r.caption || "(no caption)", row);
      if (r.media_url?.startsWith("https://")) {
        const link = make("a", "View media", row);
        link.href = r.media_url;
        link.target = "_blank";
        link.rel = "noopener";
        link.style.cssText = "display:block;color:#b58cff;margin-bottom:8px";
      }
      [["Dismiss", false], ["Remove post", true]].forEach(([label, remove]) => {
        const button = make("button", label, row);
        button.onclick = async () => {
          if (!confirm(label + "?")) return;
          button.disabled = true;
          const result = await db.rpc("gx_resolve_report", { p_report: r.id, p_remove: remove });
          if (result.error) alert(result.error.message);
          show();
        };
      });
    });
  }

  addEventListener("hashchange", show);
  db.auth.onAuthStateChange(() => setTimeout(show, 300));
})();