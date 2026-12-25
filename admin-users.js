/* GRADE X Admin: search, suspend and restore users. */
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

  function evidence(box, data) {
    const section = (title, items, text, media) => {
      make("strong", title + " (" + items.length + ")", box).style.cssText = "display:block;margin-top:12px";
      if (!items.length) make("small", "Nothing found.", box);
      items.forEach(item => {
        make("p", new Date(item.created_at).toLocaleString() + " · " + text(item), box);
        const url = media?.(item);
        if (url?.startsWith("https://")) {
          const link = make("a", "Open media", box);
          link.href = url;
          link.target = "_blank";
          link.rel = "noopener";
          link.style.color = "#b58cff";
        }
      });
    };
    section("Reports against them", data.reports, r => r.reason + " (" + r.status + ")");
    section("Admin history", data.history, h => h.action);
    section("Posts", data.posts, p => p.caption || "(no caption)", p => p.media_url);
    section("Comments", data.comments, c => c.content);
    section("Stories", data.stories, () => "Story",
      s => db.storage.from("Grade-x").getPublicUrl(s.media_path).data.publicUrl);
  }

  function show() {
    if (location.hash !== "#users") return;
    const page = document.getElementById("other");
    page.replaceChildren();
    page.classList.remove("empty");
    make("h2", "Users", page);
    const search = make("input", "", page);
    search.placeholder = "Search name or username";
    search.style.cssText = "width:100%;padding:12px;margin-bottom:8px;border-radius:12px;border:1px solid #4a1d9e;background:#12052f;color:#fff;font:inherit";
    const list = make("div", "", page);
    let timer, run = 0;

    async function load() {
      const current = ++run;
      const { data, error } = await db.rpc("gx_user_list", { p_search: search.value.trim() });
      if (current !== run) return;
      list.replaceChildren();
      if (error) return make("p", error.message, list);
      if (!data.length) make("p", "No users found.", list);
      data.forEach(u => {
        const row = make("div", "", list);
        row.className = "request";
        make("strong", (u.display_name || "Student") + (u.username ? " @" + u.username : ""), row);
        make("small", !u.suspended ? "Active" : u.review === "pending" ? "Suspended · review requested" : "Suspended", row);
        if (u.strikes) make("p", "Strikes: " + u.strikes + (u.strikes >= 3 ? " · suspension recommended" : ""), row);
        if (u.suspended) make("p", "Reason: " + (u.reason || "none recorded"), row);
        if (u.review === "pending") {
          make("p", "Their appeal: " + u.message, row);
          make("small", "Decide by " + new Date(u.due).toLocaleDateString(), row);
        }
        let choice = null;
        if (!u.suspended) {
          choice = make("select", "", row);
          choice.style.cssText = "display:block;width:100%;margin:8px 0;padding:10px;border-radius:10px;background:#12052f;color:#fff;border:1px solid #4a1d9e;font:inherit";
          ["Choose a reason", "Spam or scams", "Bullying or harassment", "Hate speech", "Sexual content",
            "Violence or threats", "Impersonation", "Copyright violation", "Cheating"]
            .forEach((text, i) => { make("option", text, choice).value = i ? text : ""; });
        }
        const act = (label, fn, args) => {
          const button = make("button", label, row);
          button.onclick = async () => {
            if (label === "Suspend" && !choice.value) return alert("Choose a reason first.");
            if (!confirm(label + ": " + (u.display_name || "this user") + "?")) return;
            button.disabled = true;
            if (label === "Suspend") args.p_reason = choice.value;
            const result = await db.rpc(fn, args);
            if (result.error) alert(result.error.message);
            load();
          };
        };
        const view = make("button", "View activity", row);
        const box = make("div", "", row);
        view.onclick = async () => {
          if (box.childElementCount) return box.replaceChildren();
          view.disabled = true;
          const { data, error } = await db.rpc("gx_user_evidence", { p_user: u.id });
          view.disabled = false;
          if (error) return alert(error.message);
          evidence(box, data);
        };
        act(u.suspended ? "Restore" : "Suspend", "gx_set_suspended", { p_user: u.id, p_suspend: !u.suspended });
        if (u.suspended) {
          const remove = make("button", "Delete account", row);
          remove.style.cssText = "border-color:#ff4d6d;color:#ff8097";
          remove.onclick = async () => {
            const typed = prompt("This permanently deletes " + (u.display_name || "this user") + ". Type DELETE to confirm.");
            if (typed !== "DELETE") return;
            remove.disabled = true;
            const result = await db.rpc("gx_delete_account", { p_user: u.id });
            if (result.error) alert(result.error.message);
            load();
          };
        }
        if (u.review === "pending") act("Decline review", "gx_decline_review", { p_user: u.id });
      });
    }

    search.oninput = () => { clearTimeout(timer); timer = setTimeout(load, 400); };
    load();
  }

  addEventListener("hashchange", show);
  db.auth.onAuthStateChange((event) => { if (event !== "TOKEN_REFRESHED") setTimeout(show, 300); });
})();
