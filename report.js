/* GRADE X: report a post. */
(() => {
  function sheetFor(postId) {
    const sheet = document.createElement("div");
    sheet.className = "gx-sheet";
    sheet.innerHTML = `<div><h3>Report post</h3>
      ${["Spam", "Abuse or bullying", "Sexual content", "Violence", "Copyright", "Other"]
        .map(r => `<button type="button" data-reason="${r}">${r}</button>`).join("")}
      <button type="button" data-reason="">Cancel</button></div>`;
    sheet.onclick = async event => {
      const reason = event.target.dataset.reason;
      if (reason === undefined) return;
      sheet.remove();
      if (!reason) return;
      const { error } = await db.from("gx_reports").insert({ post_id: postId, reason });
      if (error) return alert(error.code === "23505" ? "You already reported this post." : error.message);
      alert("Thanks. Your report was sent.");
    };
    document.body.append(sheet);
  }

  function addButtons() {
    document.querySelectorAll(".gx-modern-post").forEach(post => {
      const menu = post.querySelector(".gx-modern-post-menu");
      // Your own posts have no Follow button, so they get no Report button
      if (!menu || menu.querySelector(".gx-report") || !post.querySelector(".gx-modern-follow")) return;
      const button = document.createElement("button");
      button.type = "button";
      button.className = "gx-report";
      button.textContent = "Report post";
      button.onclick = () => { menu.hidden = true; sheetFor(post.dataset.postId); };
      menu.append(button);
    });
  }

  new MutationObserver(addButtons).observe(document.body, { childList: true, subtree: true });
  addButtons();
})();