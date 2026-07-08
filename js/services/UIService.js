/* =====================================================
   UIService
   Small static helpers for Loading overlay / Toasts / Modal.
   Kept in one place so every view talks to the UI the same way.
   ===================================================== */

export class UIService {
  static loadingOverlay = document.getElementById("loading-overlay");
  static loadingText = document.getElementById("loading-text");
  static toastContainer = document.getElementById("toast-container");
  static modalOverlay = document.getElementById("modal-overlay");
  static modalBody = document.getElementById("modal-body");
  static modalCloseBtn = document.getElementById("modal-close-btn");

  static init() {
    UIService.modalCloseBtn?.addEventListener("click", () =>
      UIService.closeModal(),
    );
    UIService.modalOverlay?.addEventListener("click", (e) => {
      if (e.target === UIService.modalOverlay) UIService.closeModal();
    });
  }

  static showLoading(text = "Loading...") {
    if (!UIService.loadingOverlay) return;
    UIService.loadingText.textContent = text;
    UIService.loadingOverlay.classList.remove("hidden");
  }

  static hideLoading() {
    UIService.loadingOverlay?.classList.add("hidden");
  }

  /**
   * Show a toast message.
   * @param {string} message
   * @param {"success"|"error"|"info"} type
   */
  static toast(message, type = "info") {
    if (!UIService.toastContainer) return;

    const icons = {
      success: "fa-solid fa-circle-check",
      error: "fa-solid fa-circle-exclamation",
      info: "fa-solid fa-circle-info",
    };

    const el = document.createElement("div");
    el.className = `toast ${type}`;
    el.innerHTML = `
      <i class="${icons[type] || icons.info}"></i>
      <span>${message}</span>
      <button class="toast-close"><i class="fa-solid fa-xmark"></i></button>
    `;

    el.querySelector(".toast-close").addEventListener("click", () =>
      el.remove(),
    );
    UIService.toastContainer.appendChild(el);

    setTimeout(() => el.remove(), 4000);
  }

  static openModal(html) {
    if (!UIService.modalOverlay) return;
    UIService.modalBody.innerHTML = html;
    UIService.modalOverlay.classList.remove("hidden");
  }

  static closeModal() {
    UIService.modalOverlay?.classList.add("hidden");
    if (UIService.modalBody) UIService.modalBody.innerHTML = "";
  }

  /**
   * Confirm dialog using SweetAlert2 (already loaded via CDN in index.html)
   * with a plain `confirm()` fallback so the app never breaks if the CDN fails.
   */
  static async confirm({ title, text, confirmText = "Yes", danger = true }) {
    if (window.Swal) {
      const result = await window.Swal.fire({
        title,
        text,
        icon: danger ? "warning" : "question",
        showCancelButton: true,
        confirmButtonText: confirmText,
        cancelButtonText: "Cancel",
        confirmButtonColor: danger ? "#dc2626" : "#084887",
      });
      return result.isConfirmed;
    }
    return window.confirm(`${title}\n${text || ""}`);
  }
}

