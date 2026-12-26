/* GRADE X Admin: content, library, arena, logs, settings and recent activity. */
(() => {
  if (!window.supabase) return;
  const db = window.supabase.createClient("https://vkojdzbhautxwcujmjiu.supabase.co",
    "sb_publishable_tbsTO1TPgn5KDoynYC8szQ_w69EiGJc", { auth: { storageKey: "gx-admin-auth" } });
  const titles = { content: "Recent posts and stories", library: "Library uploads",
    arena: "Arena rooms", logs: "Admin actions", settings: "Admins" };
  const make = (tag, text, parent) => {
    const el = document.createElement(tag);
    if (text) el.textContent = text;
    parent.append(el);
    return el;
  };

  function rows(box, items) {
    if (!items.length) make("p", "Nothing here yet.", box);
    items.forEach(item => {
      const row = make("div", "", box);
      row.className = "request";
      make("strong", item.title || "(no title)", row);
      make("small", [item.sub, item.at && new Date(item.at).toLocaleString()].filter(Boolean).join(" · "), row);
      const url = item.path
        ? db.storage.from("Grade-x").getPublicUrl(item.path).data.publicUrl : item.url;
      if (url?.startsWith("https://")) {
        const link = make("a", "Open media", row);
        link.href = url;
        link.target = "_blank";
        link.rel = "noopener";
        link.style.cssText = "display:block;color:#b58cff;margin:6px 0";
      }
      if (item.kind) {
        const button = make("button", "Remove", row);
        button.onclick = async () => {
          if (!confirm("Remove this " + item.kind + "? This cannot be undone.")) return;
          button.disabled = true;
          const { error } = await db.rpc("gx_admin_remove", { p_kind: item.kind, p_id: item.id });
          if (error) return alert(error.message);
          row.remove();
        };
      }
    });
  }

  async function show() {
    if (!(await db.auth.getSession()).data.session) return;
    const name = location.hash.slice(1);
    const page = titles[name] ? name : (!name || name === "dashboard") ? "activity" : null;
    if (!page) return;
    const { data, error } = await db.rpc("gx_admin_page", { p_page: page });
    if (location.hash.slice(1) !== name) return;
    const box = page === "activity"
      ? document.querySelector(".bottom .card:first-child") : document.getElementById("other");
    box.replaceChildren();
    box.classList.remove("empty");
    make("h2", page === "activity" ? "Recent Activity" : titles[page], box);
    if (error) return make("p", error.message, box);
    rows(box, data);
  }

  addEventListener("hashchange", show);
  db.auth.onAuthStateChange(event => { if (event !== "TOKEN_REFRESHED") setTimeout(show, 600); });
})();