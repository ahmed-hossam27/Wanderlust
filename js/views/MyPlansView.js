import { BaseView } from "./BaseView.js";
import { StorageService } from "../services/StorageService.js";
import { UIService } from "../services/UIService.js";

/* =====================================================
   MyPlansView
   ===================================================== */

export class MyPlansView extends BaseView {
  constructor(state) {
    super("my-plans-view", state);
    this.content = document.getElementById("plans-content");
    this.activeFilter = "all";

    document
      .getElementById("clear-all-plans-btn")
      .addEventListener("click", () => this._clearAll());
    document
      .getElementById("start-exploring-btn")
      .addEventListener("click", () => {
        document.querySelector('.nav-item[data-view="dashboard"]').click();
      });

    this.qsa(".plan-filter").forEach((btn) =>
      btn.addEventListener("click", () => {
        this.activeFilter = btn.dataset.filter;
        this.qsa(".plan-filter").forEach((b) =>
          b.classList.toggle("active", b === btn),
        );
        this._render();
      }),
    );

    window.addEventListener("plans:changed", () => this._render());
  }

  async load() {
    this._render();
  }

  _render() {
    const all = StorageService.getAll();
    const counts = {
      all: all.length,
      holiday: all.filter((p) => p.type === "holiday").length,
      event: all.filter((p) => p.type === "event").length,
      longweekend: all.filter((p) => p.type === "longweekend").length,
    };
    document.getElementById("filter-all-count").textContent = counts.all;
    document.getElementById("filter-holiday-count").textContent =
      counts.holiday;
    document.getElementById("filter-event-count").textContent = counts.event;
    document.getElementById("filter-lw-count").textContent = counts.longweekend;

    const badge = document.getElementById("plans-count");
    badge.textContent = counts.all;
    badge.classList.toggle("hidden", counts.all === 0);

    const plans = StorageService.getByType(this.activeFilter);

    if (!plans.length) {
      this.content.innerHTML = `
        <div class="empty-state">
          <div class="empty-icon"><i class="fa-solid fa-heart-crack"></i></div>
          <h3>No Saved Plans Yet</h3>
          <p>Start exploring and save holidays, events, or long weekends you like!</p>
          <button class="btn-primary" id="start-exploring-btn">
            <i class="fa-solid fa-compass"></i> Start Exploring
          </button>
        </div>`;
      document
        .getElementById("start-exploring-btn")
        .addEventListener("click", () => {
          document.querySelector('.nav-item[data-view="dashboard"]').click();
        });
      return;
    }

    this.content.innerHTML = plans.map((p) => this._card(p)).join("");

    this.content.querySelectorAll(".btn-plan-remove").forEach((btn) =>
      btn.addEventListener("click", () => {
        StorageService.remove(btn.dataset.id);
        UIService.toast("Removed from My Plans", "info");
        window.dispatchEvent(new CustomEvent("plans:changed"));
      }),
    );
  }

  _card(p) {
    const typeLabels = {
      holiday: "Holiday",
      event: "Event",
      longweekend: "Long Weekend",
    };
    return `
      <div class="plan-card">
        <span class="plan-card-type ${p.type}">${typeLabels[p.type]}</span>
        <div class="plan-card-content">
          <h4>${p.title}</h4>
          <div class="plan-card-details">
            <div><i class="${p.icon}"></i>${p.dateLabel}</div>
            <div><i class="fa-solid fa-location-dot"></i>${p.subLabel}</div>
          </div>
          <div class="plan-card-actions">
            <button class="btn-plan-remove" data-id="${p.id}">
              <i class="fa-solid fa-trash"></i> Remove
            </button>
          </div>
        </div>
      </div>`;
  }

  async _clearAll() {
    if (!StorageService.getAll().length) return;
    const confirmed = await UIService.confirm({
      title: "Clear all saved plans?",
      text: "This cannot be undone.",
      confirmText: "Clear All",
    });
    if (confirmed) {
      StorageService.clearAll();
      UIService.toast("All plans cleared", "success");
      window.dispatchEvent(new CustomEvent("plans:changed"));
    }
  }
}

