/* GRADE X styled replacements for the browser's alert, confirm and prompt. */
(() => {
  let queue = Promise.resolve();
  function ask(message, type) {
    const run = () => new Promise(done => {
      const box = document.createElement("div");
      box.className = "gx-dialog";
      box.innerHTML = '<div role="alertdialog" aria-modal="true"><h3>GRADE <b>X</b></h3><p></p><input maxlength="20" hidden><footer><button type="button" data-a="no">Cancel</button><button type="button" data-a="yes">OK</button></footer></div>';
      box.querySelector("p").textContent = message;
      const input = box.querySelector("input"), no = box.querySelector('[data-a="no"]');
      input.hidden = type !== "prompt";
      no.hidden = type === "alert";
      box.onclick = e => {
        e.stopPropagation();
        const a = e.target.dataset.a;
        if (!a) return;
        box.remove();
        done(type === "prompt" ? (a === "yes" ? input.value : null) : a === "yes");
      };
      document.body.append(box);
      (type === "prompt" ? input : box.querySelector('[data-a="yes"]')).focus();
    });
    const result = queue.then(run);
    queue = result;
    return result;
  }
  window.alert = message => { ask(String(message), "alert"); };
  window.gxConfirm = message => ask(message, "confirm");
  window.gxPrompt = message => ask(message, "prompt");
})();
