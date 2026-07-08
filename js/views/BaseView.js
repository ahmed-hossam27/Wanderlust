import { StorageService } from "../services/StorageService.js";
import { UIService } from "../services/UIService.js";

/* =====================================================
   BaseView
   Abstract-ish parent class. Every concrete view
   (Dashboard, Holidays, Events, Weather, ...) extends this
   and implements load(). Shared DOM helpers live here so
   subclasses stay focused on "what to render".
   ===================================================== */

export class BaseView {
  /**
   * @param {string} sectionId  id of the <section class="view"> element
   * @param {import('../state/AppState.js').AppState} state
   */
  constructor(sectionId, state) {
    this.sectionId = sectionId;
    this.section = document.getElementById(sectionId);
    this.state = state;
    this.loaded = false; // simple flag so we don't refetch every single click
  }

  /** Called by the router/App every time this view becomes active. */
  async activate() {
    await this.load();
  }

  /** Subclasses override this. */
  async load() {
    throw new Error("load() must be implemented by subclass");
  }

  qs(selector) {
    return this.section?.querySelector(selector);
  }

  qsa(selector) {
    return [...(this.section?.querySelectorAll(selector) || [])];
  }

  /**
   * Fill the small "current selection" pill shown in most view headers
   * (flag + country + city/year) if that view has one.
   */
  updateSelectionBadge({ extraLabel, extraClass = "selection-city" } = {}) {
    const wrapper = this.qs(".view-header-selection");
    if (!wrapper) return;

    wrapper.style.display = "flex";
    wrapper.innerHTML = `
      <div class="current-selection-badge">
        <img src="${this.state.selectedFlag}" alt="${this.state.selectedCountryName}" class="selection-flag">
        <span>${this.state.selectedCountryName}</span>
        ${extraLabel ? `<span class="${extraClass}">${extraLabel}</span>` : ""}
      </div>
    `;
  }

  /**
   * Wire every ".save-plan-btn" inside this view's content so clicking it
   * toggles the item in localStorage and updates the icon/heart state.
   * Expects each button to carry data-plan attributes (JSON encoded).
   * @param {(plan: import('../state/Plan.js').Plan) => void} onChange callback fired after save/unsave
   */
  bindSaveButtons(container, onChange) {
    container.querySelectorAll(".js-save-btn").forEach((btn) => {
      const plan = JSON.parse(btn.dataset.plan);
      this._refreshSaveButton(btn, plan.id);

      btn.addEventListener("click", (e) => {
        e.stopPropagation();
        if (StorageService.isSaved(plan.id)) {
          StorageService.remove(plan.id);
          UIService.toast("Removed from My Plans", "info");
        } else {
          StorageService.save(plan);
          UIService.toast("Saved to My Plans", "success");
        }
        this._refreshSaveButton(btn, plan.id);
        onChange?.(plan);
        window.dispatchEvent(new CustomEvent("plans:changed"));
      });
    });
  }

  _refreshSaveButton(btn, id) {
    const saved = StorageService.isSaved(id);
    btn.classList.toggle("saved", saved);
    const icon = btn.querySelector("i");
    if (icon)
      icon.className = saved ? "fa-solid fa-heart" : "fa-regular fa-heart";
  }
}

