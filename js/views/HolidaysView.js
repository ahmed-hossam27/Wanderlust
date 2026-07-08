import { BaseView } from "./BaseView.js";
import { ApiService } from "../services/ApiService.js";
import { Plan } from "../models/Plan.js";

/* =====================================================
   HolidaysView
   ===================================================== */

export const MONTHS = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];

export class HolidaysView extends BaseView {
  constructor(state) {
    super("holidays-view", state);
    this.content = document.getElementById("holidays-content");
  }

  async load() {
    this.updateSelectionBadge({
      extraLabel: this.state.selectedYear,
      extraClass: "selection-year",
    });
    this.content.innerHTML = `<div class="empty-state"><i class="fa-solid fa-spinner fa-spin fa-2x"></i></div>`;

    try {
      const cacheKey = this.state.cacheKey(
        "holidays",
        this.state.selectedCountryCode,
        this.state.selectedYear,
      );
      const holidays =
        this.state.getCache(cacheKey) ||
        this.state.setCache(
          cacheKey,
          await ApiService.getPublicHolidays(
            this.state.selectedYear,
            this.state.selectedCountryCode,
          ),
        );

      if (!holidays.length) {
        this.content.innerHTML = this._emptyState();
        return;
      }

      this.content.innerHTML = holidays.map((h) => this._card(h)).join("");
      this.bindSaveButtons(this.content);
    } catch (err) {
      console.error(err);
      this.content.innerHTML = this._emptyState(
        "Couldn't load holidays for this country.",
      );
    }
  }

  _card(h) {
    const date = new Date(h.date);
    const day = date.getDate();
    const month = MONTHS[date.getMonth()];
    const weekday = date.toLocaleDateString("en-US", { weekday: "long" });
    const plan = Plan.fromHoliday(h, this.state.selectedCountryName);

    return `
      <div class="holiday-card">
        <div class="holiday-card-header">
          <div class="holiday-date-box"><span class="day">${day}</span><span class="month">${month}</span></div>
          <button class="holiday-action-btn js-save-btn" data-plan='${JSON.stringify(plan).replace(/'/g, "&#39;")}'>
            <i class="fa-regular fa-heart"></i>
          </button>
        </div>
        <h3>${h.localName}</h3>
        <p class="holiday-name">${h.name}</p>
        <div class="holiday-card-footer">
          <span class="holiday-day-badge"><i class="fa-regular fa-calendar"></i> ${weekday}</span>
          <div class="holiday-types">
            ${(h.types || ["Public"]).map((t) => `<span class="holiday-type-badge">${t}</span>`).join("")}
          </div>
        </div>
      </div>`;
  }

  _emptyState(message = "No public holidays found for this year.") {
    return `
      <div class="empty-state">
        <div class="empty-icon"><i class="fa-solid fa-calendar-xmark"></i></div>
        <h3>Nothing Here Yet</h3>
        <p>${message}</p>
      </div>`;
  }
}

