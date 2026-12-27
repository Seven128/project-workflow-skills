/* 时计工坊共享交互原语：模态焦点闭环 + 可撤销轻提示 */
window.AtelierUI = (() => {
  let activeModal = null;
  let lastTrigger = null;
  let toastTimer = null;

  function setShellInert(state) {
    document.body.classList.toggle("atelier-modal-open", state);
    document.querySelectorAll(".atelier-shell").forEach((el) => {
      el.inert = state;
      el.setAttribute("aria-hidden", state ? "true" : "false");
    });
  }

  function closeModal() {
    if (!activeModal) return;
    activeModal.classList.remove("is-open");
    activeModal.setAttribute("aria-hidden", "true");
    setShellInert(false);
    const restore = lastTrigger;
    activeModal = null;
    lastTrigger = null;
    if (restore && typeof restore.focus === "function") restore.focus();
  }

  function openModal(backdropEl, triggerEl) {
    if (!backdropEl) return;
    lastTrigger = triggerEl || document.activeElement;
    activeModal = backdropEl;
    setShellInert(true);
    backdropEl.classList.add("is-open");
    backdropEl.setAttribute("aria-hidden", "false");
    const firstFocusable = backdropEl.querySelector("input, select, textarea, button:not([disabled]), [tabindex]:not([tabindex='-1'])");
    if (firstFocusable) firstFocusable.focus();
  }

  function showUndoToast(toastEl, message, onUndo) {
    if (!toastEl) return;
    clearTimeout(toastTimer);
    toastEl.innerHTML = "";
    const msgSpan = document.createElement("span");
    msgSpan.textContent = message;
    toastEl.appendChild(msgSpan);
    if (typeof onUndo === "function") {
      const undoBtn = document.createElement("button");
      undoBtn.type = "button";
      undoBtn.className = "atelier-btn atelier-btn--ghost";
      undoBtn.textContent = "撤销";
      undoBtn.addEventListener("click", () => {
        clearTimeout(toastTimer);
        toastEl.classList.remove("is-open");
        onUndo();
      });
      toastEl.appendChild(undoBtn);
    }
    toastEl.classList.add("is-open");
    toastTimer = setTimeout(() => toastEl.classList.remove("is-open"), 6500);
  }

  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && activeModal) {
      e.preventDefault();
      closeModal();
    }
  });

  document.addEventListener("click", (e) => {
    if (activeModal && e.target === activeModal) closeModal();
  });

  return { openModal, closeModal, showUndoToast };
})();
