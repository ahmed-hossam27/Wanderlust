import { BaseView } from "./BaseView.js";
import { ApiService } from "../services/ApiService.js";
import { Plan } from "../models/Plan.js";

/* =====================================================
   LongWeekendsView
   ===================================================== */

export class LongWeekendsView extends BaseView {
  constructor(state) {
    super("long-weekends-view", state);
    this.content = document.getElementById("lw-content");
  }

  async load() {
    this.updateSelectionBadge({
      extraLabel: this.state.selectedYear,
      extraClass: "selection-year",
    });
    this.content.innerHTML = `<div class="empty-state"><i class="fa-solid fa-spinner fa-spin fa-2x"></i></div>`;

    try {
      const cacheKey = this.state.cacheKey(
        "lw",
        this.state.selectedCountryCode,
        this.state.selectedYear,
      );
      const weekends =
        this.state.getCache(cacheKey) ||
        this.state.setCache(
          cacheKey,
          await ApiService.getLongWeekends(
            this.state.selectedYear,
            this.state.selectedCountryCode,
          ),
        );

      // Cross-reference with public holidays so the day strip can highlight
      // which date is the actual holiday, not just which days are Sat/Sun.
      const holidaysCacheKey = this.state.cacheKey(
        "holidays",
        this.state.selectedCountryCode,
        this.state.selectedYear,
      );
      let holidayDates = new Set();
      try {
        const holidays =
          this.state.getCache(holidaysCacheKey) ||
          this.state.setCache(
            holidaysCacheKey,
            await ApiService.getPublicHolidays(
              this.state.selectedYear,
              this.state.selectedCountryCode,
            ),
          );
        holidayDates = new Set(holidays.map((h) => h.date));
      } catch {
        // Non-fatal - the day strip just falls back to weekend-only highlighting.
      }

      if (!weekends.length) {
        this.content.innerHTML = this._emptyState();
        return;
      }

      this.content.innerHTML = weekends
        .map((lw, i) => this._card(lw, i, holidayDates))
        .join("");
      this.bindSaveButtons(this.content);
    } catch (err) {
      console.error(err);
      this.content.innerHTML = this._emptyState(
        "Couldn't load long weekends for this country.",
      );
    }
  }

  _card(lw, index, holidayDates = new Set()) {
    const start = new Date(lw.startDate);
    const end = new Date(lw.endDate);
    const plan = Plan.fromLongWeekend(
      lw,
      this.state.selectedCountryName,
      index,
    );

    const days = [];
    for (let d = new Date(start); d <= end; d.setDate(d.getDate() + 1)) {
      const dow = d.getDay(); // 0 Sun ... 6 Sat
      const iso = d.toISOString().slice(0, 10);
      days.push({
        name: d.toLocaleDateString("en-US", { weekday: "short" }),
        num: d.getDate(),
        isWeekend: dow === 0 || dow === 6,
        isHoliday: holidayDates.has(iso),
      });
    }

    const status = lw.needBridgeDay ? "warning" : "success";

    return `
      <div class="lw-card ${status}">
        <div class="lw-card-header">
          <span class="lw-badge ${status}"><i class="fa-solid fa-calendar-days"></i> ${lw.dayCount} Days</span>
          <button class="holiday-action-btn js-save-btn" data-plan='${JSON.stringify(plan).replace(/'/g, "&#39;")}'>
            <i class="fa-regular fa-heart"></i>
          </button>
        </div>
        <h3>Long Weekend #${index + 1}</h3>
        <div class="lw-dates"><i class="fa-regular fa-calendar"></i> ${start.toLocaleDateString("en-US", { month: "short", day: "numeric" })} - ${end.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}</div>
        <div class="lw-info-box ${status}">
          <i class="fa-solid ${lw.needBridgeDay ? "fa-info-circle" : "fa-check-circle"}"></i>
          ${lw.needBridgeDay ? "Requires taking a bridge day off" : "No extra days off needed!"}
        </div>
        <div class="lw-days-visual">
          ${days.map((d) => `<div class="lw-day ${d.isHoliday ? "holiday" : d.isWeekend ? "weekend" : ""}"><span class="name">${d.name}</span><span class="num">${d.num}</span></div>`).join("")}
        </div>
      </div>`;
  }

  _emptyState(message = "No long weekends found for this year.") {
    return `
      <div class="empty-state">
        <div class="empty-icon"><i class="fa-solid fa-umbrella-beach"></i></div>
        <h3>Nothing Here Yet</h3>
        <p>${message}</p>
      </div>`;
  }
}
