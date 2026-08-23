import { BaseView } from "./BaseView.js";
import { ApiService } from "../services/ApiService.js";
import { Plan } from "../models/Plan.js";

/* =====================================================
   EventsView
   ===================================================== */

export class EventsView extends BaseView {
  constructor(state) {
    super("events-view", state);
    this.content = document.getElementById("events-content");
    this.events = [];
    this.activeCategory = "all";
  }

  async load() {
    this.updateSelectionBadge({ extraLabel: this.state.selectedCity });
    this.content.innerHTML = `<div class="empty-state"><i class="fa-solid fa-spinner fa-spin fa-2x"></i></div>`;

    try {
      const cacheKey = this.state.cacheKey(
        "events",
        this.state.selectedCountryCode,
        this.state.selectedCity,
      );
      this.events =
        this.state.getCache(cacheKey) ||
        this.state.setCache(
          cacheKey,
          await ApiService.getEvents(
            this.state.selectedCountryCode,
            this.state.selectedCity,
          ),
        );
      this.activeCategory = "all";
      this._render();
    } catch (err) {
      console.error(err);
      this.content.innerHTML = this._emptyState(
        "Couldn't load events right now.",
      );
    }
  }

  _render() {
    const categories = ["all", ...new Set(this.events.map((e) => e.category))];
    const icons = {
      all: "fa-solid fa-layer-group",
      Music: "fa-solid fa-music",
      Sports: "fa-solid fa-futbol",
      Arts: "fa-solid fa-masks-theater",
    };
    const filtered =
      this.activeCategory === "all"
        ? this.events
        : this.events.filter((e) => e.category === this.activeCategory);

    const filters = `
      <div class="events-filters">
        ${categories
          .map(
            (c) =>
              `<button class="filter-chip ${c === this.activeCategory ? "active" : ""}" data-category="${c}">
                <i class="${icons[c] || "fa-solid fa-tag"}"></i> ${c === "all" ? "All" : c}
              </button>`,
          )
          .join("")}
      </div>`;

    const grid = filtered.length
      ? `<div class="events-grid-layout">${filtered.map((e) => this._card(e)).join("")}</div>`
      : this._emptyState("No events match this filter.");

    this.content.innerHTML = filters + grid;

    this.qsa(".filter-chip").forEach((chip) =>
      chip.addEventListener("click", () => {
        this.activeCategory = chip.dataset.category;
        this._render();
      }),
    );

    this.bindSaveButtons(this.content);
  }

  _card(e) {
    const plan = Plan.fromEvent(e);
    const dateLabel = e.date
      ? new Date(`${e.date}T${e.time || "00:00:00"}`).toLocaleString("en-US", {
          month: "short",
          day: "numeric",
          year: "numeric",
          hour: "2-digit",
          minute: "2-digit",
        })
      : "Date TBA";

    return `
      <div class="event-card">
        <div class="event-card-image">
          <img src="${e.image || "https://images.unsplash.com/photo-1492684223066-81342ee5ff30?w=400&h=200&fit=crop"}" alt="${e.name}">
          <span class="event-card-category" data-cat="${(e.category || "").toLowerCase()}">${e.category}</span>
          <button class="event-card-save js-save-btn" data-plan='${JSON.stringify(plan).replace(/'/g, "&#39;")}'>
            <i class="fa-regular fa-heart"></i>
          </button>
        </div>
        <div class="event-card-body">
          <h3>${e.name}</h3>
          <div class="event-card-info">
            <div><i class="fa-regular fa-calendar"></i>${dateLabel}</div>
            <div><i class="fa-solid fa-location-dot"></i>${e.venue}</div>
          </div>
          <div class="event-card-footer">
            <div class="event-price">${e.priceMin ? `${e.priceMin} ${e.currency || ""}` : "Free"}<span> ${e.priceMin ? "onwards" : ""}</span></div>
            <a href="${e.url}" target="_blank" class="btn-buy-ticket"><i class="fa-solid fa-ticket"></i> ${e.isMock ? "Details" : "Buy Tickets"}</a>
          </div>
        </div>
      </div>`;
  }

  _emptyState(message) {
    return `
      <div class="empty-state">
        <div class="empty-icon"><i class="fa-solid fa-ticket"></i></div>
        <h3>No Events Found</h3>
        <p>${message}</p>
      </div>`;
  }
}
