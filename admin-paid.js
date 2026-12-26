(() => {
  const db = window.supabase.createClient("https://vkojdzbhautxwcujmjiu.supabase.co",
    "sb_publishable_tbsTO1TPgn5KDoynYC8szQ_w69EiGJc", { auth: { storageKey: "gx-admin-auth" } });
  const make = (tag, text, parent) => {
    const el = document.createElement(tag);
    el.textContent = text;
    parent.append(el);
    return el;
  };
  async function show() {
    if (location.hash !== "#wallet") return;
    const { data, error } = await db.functions.invoke("paid-verify", { body: { action: "list" } });
    if (location.hash !== "#wallet") return;
    const page = document.getElementById("other");
    page.replaceChildren();
    page.classList.remove("empty");
    if (error) return make("p", error.message, page);
    make("h2", "Paid verification (" + data.length + ")", page);
    data.forEach(r => {
      const row = make("div", "", page);
      row.className = "request";
      make("strong", (r.person?.display_name || "Student") + " @" + (r.person?.username || ""), row);
      make("small", r.status + " · " + r.period, row);
      const buttons = r.status === "paid"
        ? [["Approve", "approve"], ["Reject and refund", "reject"]]
        : [["Revoke and stop billing", "revoke"]];
      buttons.forEach(([label, action]) => {
        const b = make("button", label, row);
        b.onclick = async () => {
          if (!confirm(label + "?")) return;
          b.disabled = true;
          const result = await db.functions.invoke("paid-verify", { body: { action, id: r.id } });
          if (result.error) alert((await result.error.context?.json?.())?.error || result.error.message);
          show();
        };
      });
    });
  }
  addEventListener("hashchange", show);
  db.auth.onAuthStateChange(() => setTimeout(show, 300));
})();