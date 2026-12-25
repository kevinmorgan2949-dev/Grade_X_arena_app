/* GRADE X: tell people when a post was removed. */
(() => {
  async function check() {
    if (!(await db.auth.getSession()).data.session) return;
    const { data, error } = await db.rpc("gx_new_strikes");
    if (error) return console.error("GX strikes:", error);
    if (data?.length) {
      alert("Your post was removed for: " + data.map(s => s.reason).join(", ") +
        ". You now have " + data[0].total + " strike(s). At 3, your account may be suspended.");
    }
  }
  db.auth.onAuthStateChange(event => { if (event !== "TOKEN_REFRESHED") setTimeout(check, 1500); });
})();
