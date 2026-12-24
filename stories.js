/* GRADE X story (24h) and profile highlights. Data lives in Supabase only. */
(() => {
  const $ = s => document.querySelector(s);
  const home = $("#viewHome"), profile = $("#viewProfile");
  const row = $(".ig-stories"), rail = $(".gx-profile-highlights");
  const mine = row.firstElementChild;
  const url = path => db.storage.from(BUCKET_NAME).getPublicUrl(path).data.publicUrl;
  const me = async () => (await db.auth.getSession()).data.session?.user.id;
  const fail = e => { console.error("GX stories:", e); alert(e.message || "Something went wrong."); };

  const picker = document.createElement("input");
  picker.type = "file"; picker.accept = "image/jpeg,image/png,image/webp"; picker.hidden = true;
  document.body.append(picker);
  let highlightTitle = null;

  function choose(title) { highlightTitle = title; picker.value = ""; picker.click(); }

  async function highlightId(uid, title) {
    const found = await db.from("gx_highlights").select("id").eq("user_id", uid).eq("title", title).maybeSingle();
    if (found.error) throw found.error;
    if (found.data) return found.data.id;
    const made = await db.from("gx_highlights").insert({ user_id: uid, title }).select("id").single();
    if (made.error) throw made.error;
    return made.data.id;
  }

  picker.onchange = async () => {
    const file = picker.files[0], uid = await me();
    if (!file) return;
    if (!uid) return alert("Sign in first.");
    if (file.size > 5 * 1024 * 1024) return alert("Choose a photo under 5 MB.");
    try {
      const path = "stories/" + uid + "/" + Date.now() + "." + file.type.split("/")[1];
      const up = await db.storage.from(BUCKET_NAME).upload(path, file);
      if (up.error) throw up.error;
      const item = { user_id: uid, media_path: path };
      if (highlightTitle) {
        item.highlight_id = await highlightId(uid, highlightTitle);
        item.expires_at = new Date().toISOString(); // highlight only, not a story
      }
      const { error } = await db.from("gx_stories").insert(item);
      if (error) throw error;
      load();
    } catch (e) { fail(e); }
  };

  function view(items, uid) {
    let i = 0, timer;
    const box = document.createElement("div");
    box.className = "gx-story-viewer";
    box.innerHTML = '<img alt="Story"><div><button data-a="close">Close</button><button data-a="keep">Add to highlight</button><button data-a="del">Delete</button></div>';
    const close = () => { clearTimeout(timer); box.remove(); load(); };
    const show = () => {
      clearTimeout(timer);
      if (i >= items.length) return close();
      box.querySelector("img").src = url(items[i].media_path);
      const own = items[i].user_id === uid;
      box.querySelectorAll('[data-a="keep"],[data-a="del"]').forEach(b => b.hidden = !own);
      timer = setTimeout(() => { i++; show(); }, 5000);
    };
    box.onclick = async e => {
      const action = e.target.dataset.a;
      if (!action) { i++; return show(); }
      if (action === "close") return close();
      clearTimeout(timer);
      try {
        let result;
        if (action === "del") {
          if (!confirm("Delete this photo?")) return show();
          result = await db.from("gx_stories").delete().eq("id", items[i].id);
        } else {
          const title = prompt("Highlight name")?.trim();
          if (!title) return show();
          result = await db.from("gx_stories").update({ highlight_id: await highlightId(uid, title.slice(0, 20)) }).eq("id", items[i].id);
        }
        if (result.error) throw result.error;
        close();
      } catch (err) { fail(err); }
    };
    document.body.append(box);
    show();
  }

  function circle(className, inner, label, onclick) {
    const item = document.createElement("div");
    item.className = className;
    const small = document.createElement(className === "ig-story-item" ? "span" : "small");
    small.textContent = label;
    item.append(inner, small);
    item.onclick = onclick;
    return item;
  }

  function picture(src, fallback) {
    const holder = document.createElement("span");
    holder.className = "gx-circle";
    if (src) { const img = document.createElement("img"); img.src = src; img.alt = ""; holder.append(img); }
    else holder.textContent = fallback;
    return holder;
  }

  let run = 0;
  async function load() {
    const current = ++run, uid = await me();
    if (!uid) return;
    const follows = await db.from("gx_follows").select("following_id").eq("follower_id", uid);
    const ids = [uid, ...(follows.data || []).map(f => f.following_id)];
    const [active, highlights, kept] = await Promise.all([
      db.from("gx_stories").select("*").in("user_id", ids).gt("expires_at", new Date().toISOString()).order("created_at"),
      db.from("gx_highlights").select("*").eq("user_id", uid).order("created_at"),
      db.from("gx_stories").select("*").eq("user_id", uid).not("highlight_id", "is", null).order("created_at")
    ]);
    const error = active.error || highlights.error || kept.error;
    if (error) return console.error("GX stories:", error);
    const people = await db.from("student_public_profiles").select("id,display_name,full_name,username,avatar_url")
      .in("id", [...new Set(active.data.map(s => s.user_id))]);
    if (current !== run) return;

    row.replaceChildren(mine);
    const own = active.data.filter(s => s.user_id === uid);
    mine.onclick = e => {
      if (own.length && !e.target.closest(".gx-add")) view(own, uid);
      else choose(null);
    };
    mine.querySelector(".ig-story-avatar").textContent = own.length ? "▶" : "＋";
    mine.querySelector("span").textContent = own.length ? "Your story" : "Add story";
    if (own.length) {
      const add = document.createElement("b"); add.className = "gx-add"; add.textContent = "＋";
      mine.querySelector(".ig-story-avatar").append(add);
    }
    (people.data || []).filter(p => p.id !== uid).forEach(p => {
      const ring = document.createElement("div"); ring.className = "ig-story-ring";
      const avatar = picture(p.avatar_url, "👤"); avatar.classList.add("ig-story-avatar");
      ring.append(avatar);
      row.append(circle("ig-story-item", ring, p.display_name || p.full_name || p.username || "Student",
        () => view(active.data.filter(s => s.user_id === p.id), uid)));
    });

    rail.replaceChildren(circle("gx-profile-highlight", picture(null, "＋"), "New", () => {
      const title = prompt("Highlight name")?.trim();
      if (title) choose(title.slice(0, 20));
    }));
    highlights.data.forEach(h => {
      const items = kept.data.filter(s => s.highlight_id === h.id);
      if (items.length) rail.append(circle("gx-profile-highlight",
        picture(url(items.at(-1).media_path)), h.title, () => view(items, uid)));
    });
  }

  rail.replaceChildren(); // drop the placeholders
  row.replaceChildren(mine);
  mine.onclick = () => choose(null);
  [home, profile].forEach(el => new MutationObserver(() => { if (!el.hidden) load(); })
    .observe(el, { attributes: true, attributeFilter: ["hidden"] }));
  db.auth.onAuthStateChange(() => setTimeout(load, 500));
})();
