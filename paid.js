(() => {
  const call = async body => {
    const { data, error } = await db.functions.invoke("paid-verify", { body });
    if (error) throw new Error((await error.context?.json?.())?.error || error.message);
    return data;
  };
  async function open() {
    try {
      const me = await call({ action: "mine" });
      if (me.status === "paid" || me.status === "processing") return alert("Payment received. Your review is waiting.");
      if (me.status === "approved" && me.verified) {
        if (await gxConfirm("Cancel your verification subscription? Your tick stays until the paid period ends.")) {
          await call({ action: "cancel" });
          alert("Subscription cancelled.");
        }
        return;
      }
      if (me.verified) return alert("You’re already verified.");
      const sheet = document.createElement("div");
      sheet.className = "gx-sheet";
      sheet.innerHTML = `<div><h3>Get verified</h3>
        <p>The tick means reviewed by GRADE X, not ID-checked. You pay first. If we reject you or don’t decide in 7 days, you’re refunded. No refund once approved. Renews automatically until you cancel.</p>
        <button type="button" data-p="monthly">Pay ₦1,500 monthly</button>
        <button type="button" data-p="annually">Pay ₦15,000 yearly</button>
        <button type="button" data-p="">Cancel</button></div>`;
      sheet.onclick = async e => {
        const period = e.target.dataset.p;
        if (period === undefined) return;
        sheet.remove();
        if (!period) return;
        try {
          location.href = (await call({ action: "start", period, callback: location.href })).url;
        } catch (err) { alert(err.message); }
      };
      document.body.append(sheet);
    } catch (err) { alert(err.message); }
  }
  const logout = document.getElementById("gxProfileLogoutBtn");
  if (logout) {
    const row = document.createElement("button");
    row.type = "button";
    row.innerHTML = "<span>★</span><b>Get Verified (Paid)</b><i>›</i>";
    row.onclick = open;
    logout.before(row);
  }
})();