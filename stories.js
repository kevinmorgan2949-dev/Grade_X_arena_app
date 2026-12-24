/* GRADE X story (24h) and profile highlights. Data lives in Supabase only. */
(() => {
  const MAX_VIDEO_MB = 50; // Supabase Free plan ceiling; raise this on Pro
  const $ = s => document.querySelector(s);
  const home = $("#viewHome"), profile = $("#viewProfile");
  const row = $(".ig-stories"), rail = $(".gx-profile-highlights");
  const mine = row.firstElementChild;
  const url = path => db.storage.from(BUCKET_NAME).getPublicUrl(path).data.publicUrl;
  const me = async () => (await db.auth.getSession()).data.session?.user.id;
  const isVideo = path => /\.(mp4|webm|mov)$/i.test(path);
  const fail = e => { console.error("GX stories:", e); alert(e.message || "Something went wrong."); };

  const picker = document.createElement("input");
  picker.type = "file"; picker.accept = "image/jpeg,image/png,image/webp,video/mp4,video/webm,video/quicktime"; picker.hidden = true;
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
    const file = picker.files[0];
    if (!file) return;
    if (highlightTitle === true) {
      highlightTitle = prompt("Highlight name")?.trim().slice(0, 20);
      if (!highlightTitle) return;
    }
    const uid = await me();
    if (!uid) return alert("Sign in first.");
    const video = file.type.startsWith("video/");
    if (file.size > (video ? MAX_VIDEO_MB : 5) * 1024 * 1024) return alert(video ? "Choose a video under " + MAX_VIDEO_MB + " MB." : "Choose a photo under 5 MB.");
    try {
      const path = "stories/" + uid + "/" + Date.now() + "." + (video ? { "video/webm": "webm", "video/quicktime": "mov" }[file.type] || "mp4" : file.type.split("/")[1]);
      const up = await db.storage.from(BUCKET_NAME).upload(path, file);
      if (up.error) throw up.error;
      const item = { user_id: uid, media_path: path };
      const { error } = highlightTitle
        ? await db.from("gx_highlight_items").insert({ ...item, highlight_id: await highlightId(uid, highlightTitle) })
        : await db.from("gx_stories").insert(item);
      if (error) throw error;
      load();
    } catch (e) { fail(e); }
  };

  function view(items, uid, inHighlight = false) {
    let i = 0, timer;
    const box = document.createElement("div");
    box.className = "gx-story-viewer";
    box.innerHTML = '<img alt="Story"><video playsinline></video><div><button data-a="close">Close</button><button data-a="keep">Add to highlight</button><button data-a="del">Delete</button></div>';
    const close = () => { clearTimeout(timer); box.remove(); load(); };
    const show = () => {
      clearTimeout(timer);
      if (i >= items.length) return close();
      const img = box.querySelector("img"), clip = box.querySelector("video");
      const moving = isVideo(items[i].media_path);
      img.hidden = moving; clip.hidden = !moving;
      clip.pause();
      if (moving) {
        clip.src = url(items[i].media_path);
        clip.onended = () => { i++; show(); };
        clip.play().catch(() => { clip.muted = true; clip.play().catch(() => {}); });
      } else { clip.removeAttribute("src"); img.src = url(items[i].media_path); }
      const own = items[i].user_id === uid;
      box.querySelector('[data-a="keep"]').hidden = !own || inHighlight;
      box.querySelector('[data-a="del"]').hidden = !own;
      box.querySelector('[data-a="del"]').textContent = inHighlight ? "Remove from highlight" : "Delete story";
      if (!moving) timer = setTimeout(() => { i++; show(); }, 5000);
    };
    box.onclick = async e => {
      const action = e.target.dataset.a;
      if (!action) { i++; return show(); }
      if (action === "close") return close();
      clearTimeout(timer);
      box.querySelector("video").pause();
      try {
        let result;
        if (action === "del") {
          if (!confirm(inHighlight ? "Remove from this highlight?" : "Delete this story?")) return show();
          result = await db.from(inHighlight ? "gx_highlight_items" : "gx_stories").delete().eq("id", items[i].id);
        } else {
          const title = prompt("Highlight name")?.trim();
          if (!title) return show();
          result = await db.from("gx_highlight_items").insert({
            user_id: uid, media_path: items[i].media_path, highlight_id: await highlightId(uid, title.slice(0, 20)) });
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
    if (src && isVideo(src)) {
      const clip = document.createElement("video");
      clip.muted = true; clip.playsInline = true; clip.preload = "metadata"; clip.src = src + "#t=0.1";
      holder.append(clip);
    } else if (src) { const img = document.createElement("img"); img.src = src; img.alt = ""; holder.append(img); }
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
      db.from("gx_highlights").select("*").eq("user_id", uid).order("created_at", { ascending: false }),
      db.from("gx_highlight_items").select("*").eq("user_id", uid).order("created_at")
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
    const face = mine.querySelector(".ig-story-avatar");
    face.textContent = own.length ? "" : "＋";
    if (own.length) face.append(picture(url(own.at(-1).media_path)));
    mine.querySelector(".gx-add")?.remove();
    mine.querySelector(":scope > span").textContent = own.length ? "Your story" : "Add story";
    if (own.length) {
      const add = document.createElement("b"); add.className = "gx-add"; add.textContent = "＋";
      mine.querySelector(".ig-story-ring").append(add);
    }
    (people.data || []).filter(p => p.id !== uid).forEach(p => {
      const ring = document.createElement("div"); ring.className = "ig-story-ring";
      const avatar = picture(url(active.data.filter(s => s.user_id === p.id).at(-1).media_path)); avatar.classList.add("ig-story-avatar");
      ring.append(avatar);
      row.append(circle("ig-story-item", ring, p.display_name || p.full_name || p.username || "Student",
        () => view(active.data.filter(s => s.user_id === p.id), uid)));
    });

    rail.replaceChildren(circle("gx-profile-highlight", picture(null, "＋"), "New", () => choose(true)));
    highlights.data.forEach(h => {
      const items = kept.data.filter(s => s.highlight_id === h.id);
      if (items.length) rail.append(circle("gx-profile-highlight",
        picture(url(items.at(-1).media_path)), h.title, () => view(items, uid, true)));
    });
  }

  rail.replaceChildren(); // drop the placeholders
  row.replaceChildren(mine);
  mine.onclick = () => choose(null);
  [home, profile].forEach(el => new MutationObserver(() => { if (!el.hidden) load(); })
    .observe(el, { attributes: true, attributeFilter: ["hidden"] }));
  db.auth.onAuthStateChange(() => setTimeout(load, 500));
})();
