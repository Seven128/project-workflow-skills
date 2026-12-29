window.DaynoteUI = (() => {
  const triggers = new Map();
  let toastTimer = null;

  function openModal(id, triggerEl) {
    const backdrop = document.getElementById(id);
    if (!backdrop) return;
    if (triggerEl) triggers.set(id, triggerEl);
    backdrop.classList.add("is-open");
    const firstField = backdrop.querySelector("input:not([type=hidden]):not([disabled]), select:not([disabled]), textarea:not([disabled])");
    if (firstField) firstField.focus();
  }

  function closeModal(id) {
    const backdrop = document.getElementById(id);
    if (!backdrop) return;
    backdrop.classList.remove("is-open");
    const t = triggers.get(id);
    if (t && typeof t.focus === "function") t.focus();
  }

  function showUndoToast(message, onUndo) {
    let el = document.getElementById("dn-undo-toast");
    if (!el) {
      el = document.createElement("div");
      el.id = "dn-undo-toast";
      el.className = "dn-toast";
      el.setAttribute("role", "status");
      el.innerHTML = `<span class="dn-toast-msg"></span><button type="button" class="dn-toast-undo">撤销</button>`;
      document.body.appendChild(el);
    }
    el.querySelector(".dn-toast-msg").textContent = message;
    const btn = el.querySelector(".dn-toast-undo");
    btn.onclick = () => {
      el.classList.remove("is-open");
      if (toastTimer) clearTimeout(toastTimer);
      if (typeof onUndo === "function") onUndo();
    };
    el.classList.add("is-open");
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove("is-open"), 6000);
  }

  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      document.querySelectorAll(".dn-modal-backdrop.is-open").forEach((m) => closeModal(m.id));
    }
  });

  return { openModal, closeModal, showUndoToast };
})();
