/* GRADE X: lock screen for suspended accounts. */
(() => {
  let screen = null, busy = false;

  async function check() {
    if (busy) return;
    busy = true;
    try {
      const { data: auth } = await db.auth.getSession();
      if (!auth.session) return remove();
      const { data, error } = await db.rpc("gx_my_status");
      if (error) return console.error("GX status:", error);
      if (data.deleted) return removed(data.reason);
      if (!data.suspended) {
        if (screen) location.reload();
        return;
      }
      draw(data.review, data.reason, data.due);
    } finally {
      busy = false;
    }
  }

  function removed(reason) {
    if (document.getElementById("gxRemoved")) return;
    const box = document.createElement("div");
    box.id = "gxRemoved";
    box.style.cssText = "position:fixed;inset:0;z-index:160000;background:#0b0320;color:#fff;display:flex;flex-direction:column;justify-content:center;gap:14px;padding:28px;text-align:center";
    box.innerHTML = '<h2>Your account has been permanently deleted</h2><p></p><p>This email can’t be used to open a new GRADE X account.</p><button type="button" style="padding:14px;border:0;border-radius:12px;background:#7c1fff;color:#fff;font:inherit">OK</button>';
    box.querySelector("p").textContent = "Reason: " + (reason || "Breaking the community guidelines");
    box.querySelector("button").onclick = async () => {
      await db.auth.signOut({ scope: "local" });
      location.reload();
    };
    document.body.append(box);
  }

  // Show the same notice if a deleted email tries to sign in or sign up
  ["signInWithPassword", "signUp"].forEach(method => {
    const original = db.auth[method].bind(db.auth);
    db.auth[method] = async details => {
      const result = await original(details);
      if (result.error && details?.email) {
        const { data } = await db.rpc("gx_deleted_notice", { p_email: details.email });
        if (data) removed(data);
      }
      return result;
    };
  });

  function remove() {
    screen?.remove();
    screen = null;
  }

  function waiting(due) {
    const end = new Date(due);
    const left = Math.ceil((end - Date.now()) / 86400000);
    return left > 0
      ? `Your review request was sent. Reviews take up to 7 days: ${left} ${left === 1 ? "day" : "days"} left (by ${end.toLocaleDateString()}).`
      : "Your review is taking longer than 7 days. It is still waiting for a decision.";
  }

  function draw(review, reason, due) {
    const key = review === "pending" ? waiting(due) : String(review);
    if (screen && screen.dataset.review === key) return;
    remove();
    screen = document.createElement("div");
    screen.dataset.review = key;
    screen.style.cssText = "position:fixed;inset:0;z-index:150000;overflow-y:auto;background:#0b0320;color:#fff;display:flex;flex-direction:column;justify-content:center;gap:14px;padding:28px;text-align:center";
    const text = !review ? "You can ask us to review this decision."
      : review === "pending" ? waiting(due)
      : "We reviewed your account and the suspension stays.";
    screen.innerHTML = `<h2>Your account is suspended</h2><p>${text}</p>
      ${review ? "" : `<textarea maxlength="500" rows="4" placeholder="Why should your account be restored?" style="padding:12px;border-radius:12px;font:inherit;background:#190940;color:#fff;border:1px solid #4a1d9e"></textarea>
      <button type="button" data-a="review" style="padding:14px;border:0;border-radius:12px;background:#7c1fff;color:#fff;font:inherit;font-weight:700">Request review</button>`}
      <button type="button" data-a="out" style="padding:12px;border:0;background:none;color:#b4a3dc;font:inherit">Log out</button>`;
    if (reason) {
      const why = document.createElement("p");
      why.textContent = "Reason: " + reason;
      why.style.fontWeight = "700";
      screen.querySelector("h2").after(why);
    }
    screen.onclick = async event => {
      const action = event.target.dataset.a;
      if (action === "out") {
        await db.auth.signOut();
        location.reload();
      }
      if (action !== "review") return;
      const message = screen.querySelector("textarea").value.trim();
      if (message.length < 10) return alert("Write at least 10 characters.");
      event.target.disabled = true;
      const { error } = await db.rpc("gx_request_review", { p_message: message });
      event.target.disabled = false;
      if (error) return alert(error.message);
      check();
    };
    document.body.append(screen);
  }

  db.auth.onAuthStateChange(() => setTimeout(check, 300));
  setInterval(check, 60000);
  document.addEventListener("visibilitychange", () => { if (!document.hidden) check(); });
})();
