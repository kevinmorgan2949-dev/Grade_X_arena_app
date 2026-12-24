/* GRADE X verification: blue tick and request button. */
(() => {
  const seal = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path fill="#1877f2" d="M21.8 12A3 3 0 0 1 20.49 16.9A3 3 0 0 1 16.9 20.49A3 3 0 0 1 12 21.8A3 3 0 0 1 7.1 20.49A3 3 0 0 1 3.51 16.9A3 3 0 0 1 2.2 12A3 3 0 0 1 3.51 7.1A3 3 0 0 1 7.1 3.51A3 3 0 0 1 12 2.2A3 3 0 0 1 16.9 3.51A3 3 0 0 1 20.49 7.1A3 3 0 0 1 21.8 12Z"/><path fill="none" stroke="#fff" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" d="m7.5 12.3 3 3 6-6.3"/></svg>`;
  const style = document.createElement("style");
  style.textContent = `.gx-verified::after{content:"";display:inline-block;width:1.1em;height:1.1em;margin-left:4px;vertical-align:-.18em;background:url("data:image/svg+xml,${encodeURIComponent(seal)}") center/contain no-repeat}`;
  document.head.append(style);

  let verified = new Set(), loadedAt = 0, timer;
  const me = async () => (await db.auth.getSession()).data.session?.user.id;

  async function paint(force) {
    const uid = await me();
    if (!uid) return;
    if (force || Date.now() - loadedAt > 60000) {
      loadedAt = Date.now();
      const { data, error } = await db.from("gx_verified_users").select("user_id");
      if (error) return console.error("GX badges:", error);
      verified = new Set(data.map(row => row.user_id));
    }
    document.querySelectorAll(".gx-modern-post[data-author-id]").forEach(post => {
      post.querySelector(".gx-modern-author-details strong")
        ?.classList.toggle("gx-verified", verified.has(post.dataset.authorId));
    });
    document.getElementById("gxSocialProfileName")?.classList.toggle("gx-verified", verified.has(uid));
  }

  async function request() {
    const uid = await me();
    if (!uid) return alert("Sign in first.");
    await paint(true);
    if (verified.has(uid)) return alert("You’re already verified.");
    const pending = await db.from("gx_verification_requests").select("id").eq("status", "pending").limit(1);
    if (pending.error) return alert(pending.error.message);
    if (pending.data.length) return alert("Your request is waiting for review.");

    const sheet = document.createElement("div");
    sheet.className = "gx-sheet";
    sheet.innerHTML = `<div>
      <h3>Request verification</h3>
      <select class="gx-v-type" style="min-height:44px;border-radius:12px;padding:0 12px;background:#24164a;color:#fff">
        <option value="creator">Creator</option><option value="educator">Educator</option>
        <option value="organisation">Organisation</option><option value="notable">Notable</option>
      </select>
      <input class="gx-v-reason" maxlength="500" placeholder="Why should you be verified?">
      <button type="button" data-a="send">Send request</button>
      <button type="button" data-a="close">Cancel</button>
    </div>`;
    sheet.onclick = async event => {
      const action = event.target.dataset.a;
      if (action === "close") return sheet.remove();
      if (action !== "send") return;
      const reason = sheet.querySelector(".gx-v-reason").value.trim();
      if (reason.length < 10) return alert("Write at least 10 characters.");
      event.target.disabled = true;
      const { error } = await db.from("gx_verification_requests")
        .insert({ category: sheet.querySelector(".gx-v-type").value, reason });
      event.target.disabled = false;
      if (error) return alert(error.message);
      sheet.remove();
      alert("Request sent.");
    };
    document.body.append(sheet);
  }

  const logout = document.getElementById("gxProfileLogoutBtn");
  if (logout) {
    const row = document.createElement("button");
    row.type = "button";
    row.innerHTML = "<span>✓</span><b>Request Verification</b><i>›</i>";
    row.onclick = request;
    logout.before(row);
  }

  new MutationObserver(() => { clearTimeout(timer); timer = setTimeout(() => paint(), 300); })
    .observe(document.body, { childList: true, subtree: true });
  db.auth.onAuthStateChange(() => setTimeout(() => paint(true), 500));
})();