import { BaseView } from "./BaseView.js";
import { ApiService } from "../services/ApiService.js";

/* =====================================================
   SunTimesView
   ===================================================== */

export function formatLocalTime(utcIso, offsetMinutes) {
  if (!utcIso) return "--:--";
  const utcDate = new Date(utcIso);
  const local = new Date(utcDate.getTime() + offsetMinutes * 60000);
  return local.toLocaleTimeString("en-US", {
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "UTC",
  });
}

export function formatDuration(seconds) {
  if (!seconds) return "N/A";
  const h = Math.floor(seconds / 3600);
  const m = Math.round((seconds % 3600) / 60);
  return `${h}h ${m}m`;
}

export class SunTimesView extends BaseView {
  constructor(state) {
    super("sun-times-view", state);
    this.content = document.getElementById("sun-times-content");
  }

  async load() {
    this.updateSelectionBadge({ extraLabel: this.state.selectedCity });
    this.content.innerHTML = `<div class="empty-state"><i class="fa-solid fa-spinner fa-spin fa-2x"></i></div>`;

    try {
      const geoCacheKey = this.state.cacheKey(
        "geo",
        this.state.selectedCountryCode,
        this.state.selectedCity,
      );
      const geo =
        this.state.getCache(geoCacheKey) ||
        this.state.setCache(
          geoCacheKey,
          await ApiService.resolveLocation(
            this.state.selectedCountryCode,
            this.state.selectedCity,
            this.state.selectedCountryName,
          ),
        );
      const today = new Date().toISOString().slice(0, 10);

      const results = await ApiService.getSunTimes(geo.lat, geo.lon, today);
      const offsetMinutes = ApiService.getUtcOffsetMinutes(geo.timezone);

      this._render(results, offsetMinutes);
    } catch (err) {
      console.error(err);
      this.content.innerHTML = `
        <div class="empty-state">
          <div class="empty-icon"><i class="fa-solid fa-sun"></i></div>
          <h3>Sun Times Unavailable</h3>
          <p>We couldn't calculate sun times for this destination.</p>
        </div>`;
    }
  }

  _render(r, offsetMinutes) {
    const dayLengthPct = Math.min(100, ((r.day_length || 0) / 86400) * 100);

    this.content.innerHTML = `
      <div class="sun-main-card">
        <div class="sun-main-header">
          <div class="sun-location">
            <h2><i class="fa-solid fa-location-dot"></i> ${this.state.selectedCity}</h2>
            <p>Sun times for your selected location</p>
          </div>
          <div class="sun-date-display">
            <div class="date">${new Date().toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" })}</div>
            <div class="day">${new Date().toLocaleDateString("en-US", { weekday: "long" })}</div>
          </div>
        </div>

        <div class="sun-times-grid">
          <div class="sun-time-card dawn">
            <div class="icon"><i class="fa-solid fa-moon"></i></div>
            <div class="label">Dawn</div>
            <div class="time">${formatLocalTime(r.civil_twilight_begin, offsetMinutes)}</div>
            <div class="sub-label">Civil Twilight</div>
          </div>
          <div class="sun-time-card sunrise">
            <div class="icon"><i class="fa-solid fa-sun"></i></div>
            <div class="label">Sunrise</div>
            <div class="time">${formatLocalTime(r.sunrise, offsetMinutes)}</div>
            <div class="sub-label">Golden Hour Start</div>
          </div>
          <div class="sun-time-card noon">
            <div class="icon"><i class="fa-solid fa-sun"></i></div>
            <div class="label">Solar Noon</div>
            <div class="time">${formatLocalTime(r.solar_noon, offsetMinutes)}</div>
            <div class="sub-label">Sun at Highest</div>
          </div>
          <div class="sun-time-card sunset">
            <div class="icon"><i class="fa-solid fa-sun"></i></div>
            <div class="label">Sunset</div>
            <div class="time">${formatLocalTime(r.sunset, offsetMinutes)}</div>
            <div class="sub-label">Golden Hour End</div>
          </div>
          <div class="sun-time-card dusk">
            <div class="icon"><i class="fa-solid fa-moon"></i></div>
            <div class="label">Dusk</div>
            <div class="time">${formatLocalTime(r.civil_twilight_end, offsetMinutes)}</div>
            <div class="sub-label">Civil Twilight</div>
          </div>
          <div class="sun-time-card daylight">
            <div class="icon"><i class="fa-solid fa-hourglass-half"></i></div>
            <div class="label">Day Length</div>
            <div class="time">${formatDuration(r.day_length)}</div>
            <div class="sub-label">Total Daylight</div>
          </div>
        </div>
      </div>

      <div class="day-length-card">
        <h3><i class="fa-solid fa-chart-pie"></i> Daylight Distribution</h3>
        <div class="day-progress">
          <div class="day-progress-bar"><div class="day-progress-fill" style="width: ${dayLengthPct.toFixed(1)}%"></div></div>
        </div>
        <div class="day-length-stats">
          <div class="day-stat"><div class="value">${formatDuration(r.day_length)}</div><div class="label">Daylight</div></div>
          <div class="day-stat"><div class="value">${dayLengthPct.toFixed(1)}%</div><div class="label">of 24 Hours</div></div>
          <div class="day-stat"><div class="value">${formatDuration(86400 - (r.day_length || 0))}</div><div class="label">Darkness</div></div>
        </div>
      </div>
    `;
  }
}

