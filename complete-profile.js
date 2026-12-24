/* GRADE X: everyone needs a name and a unique username. Existing values are kept. */
(() => {
  let open = false;
  const hasName = name => !!name?.trim() && name.trim() !== "GRADE X Student";

  async function check() {
    if (open) return;
    const user = (await db.auth.getSession()).data.session?.user;
    if (!user) return;
    const { data, error } = await db.from("student_public_profiles")
      .select("display_name,username").eq("id", user.id).maybeSingle();
    if (error) return console.error("GX profile check:", error);
    const needName = !hasName(data?.display_name), needUser = !data?.username;
    if (open || (!needName && !needUser)) return;
    open = true;

    const box = document.createElement("form");
    box.style.cssText = "position:fixed;inset:0;z-index:140000;overflow-y:auto;background:#0b0320;color:#fff;display:flex;flex-direction:column;justify-content:center;gap:14px;padding:28px";
    const field = "padding:14px;border-radius:12px;border:1px solid #4a1d9e;background:#190940;color:#fff;font:inherit";
    box.innerHTML = `<h2>Finish your profile</h2><p>You need this to continue using GRADE X. A nickname is fine.</p>
      ${needName ? `<input name="name" maxlength="40" placeholder="Name" style="${field}">` : ""}
      ${needUser ? `<input name="username" maxlength="20" autocapitalize="none" placeholder="Username" style="${field}">` : ""}
      <p role="alert" style="color:#ff8097"></p>
      <button style="padding:14px;border:0;border-radius:12px;background:#7c1fff;color:#fff;font:inherit;font-weight:700">Continue</button>`;
    const say = text => { box.querySelector('[role="alert"]').textContent = text; };

    box.onsubmit = async event => {
      event.preventDefault();
      const changes = {};
      if (needName) {
        changes.display_name = box.elements.name.value.trim();
        if (!hasName(changes.display_name)) return say("Enter your name.");
        changes.full_name = changes.display_name;
      }
      if (needUser) {
        changes.username = box.elements.username.value.trim().toLowerCase().replace(/^@/, "");
        if (!/^[a-z0-9_]{3,20}$/.test(changes.username)) return say("Use 3 to 20 letters, numbers or underscores.");
      }
      const button = box.querySelector("button");
      button.disabled = true;
      const table = db.from("student_public_profiles");
      const saved = data
        ? await table.update(changes).eq("id", user.id)
        : await table.insert({ id: user.id, ...changes });
      if (saved.error) {
        button.disabled = false;
        return say(saved.error.code === "23505" ? "That username is taken. Try another." : saved.error.message);
      }
      // Posting, following and chat also need a row in profiles
      const name = changes.display_name || data.display_name;
      const existing = await db.from("profiles").select("id").eq("id", user.id).maybeSingle();
      if (!existing.error && !existing.data) {
        const made = await db.from("profiles").insert({ id: user.id, email: user.email, full_name: name, display_name: name });
        if (made.error) console.error("GX profile row:", made.error);
      } else if (needName) {
        await db.from("profiles").update({ display_name: name, full_name: name }).eq("id", user.id);
      }
      location.reload();
    };
    document.body.append(box);
  }

  db.auth.onAuthStateChange(() => setTimeout(check, 800));
})();
