import { BaseView } from "./BaseView.js";
import { ApiService } from "../services/ApiService.js";

/* =====================================================
   WeatherView
   ===================================================== */

/** Maps the WMO weather codes returned by Open-Meteo to a UI presentation. */
export function describeWeather(code) {
  const table = [
    { codes: [0], text: "Clear sky", icon: "fa-sun", hero: "weather-sunny" },
    {
      codes: [1, 2],
      text: "Partly cloudy",
      icon: "fa-cloud-sun",
      hero: "weather-sunny",
    },
    { codes: [3], text: "Overcast", icon: "fa-cloud", hero: "weather-cloudy" },
    { codes: [45, 48], text: "Foggy", icon: "fa-smog", hero: "weather-foggy" },
    {
      codes: [51, 53, 55, 56, 57],
      text: "Drizzle",
      icon: "fa-cloud-rain",
      hero: "weather-rainy",
    },
    {
      codes: [61, 63, 65, 66, 67, 80, 81, 82],
      text: "Rainy",
      icon: "fa-cloud-rain",
      hero: "weather-rainy",
    },
    {
      codes: [71, 73, 75, 77, 85, 86],
      text: "Snowy",
      icon: "fa-snowflake",
      hero: "weather-snowy",
    },
    {
      codes: [95, 96, 99],
      text: "Thunderstorm",
      icon: "fa-bolt",
      hero: "weather-stormy",
    },
  ];
  const match = table.find((row) => row.codes.includes(code));
  return (
    match || { text: "Weather", icon: "fa-cloud-sun", hero: "weather-default" }
  );
}

export function uvLevel(uv) {
  if (uv == null) return { label: "N/A", cls: "low" };
  if (uv < 3) return { label: "Low", cls: "low" };
  if (uv < 6) return { label: "Moderate", cls: "moderate" };
  if (uv < 8) return { label: "High", cls: "high" };
  if (uv < 11) return { label: "Very High", cls: "very-high" };
  return { label: "Extreme", cls: "extreme" };
}

export class WeatherView extends BaseView {
  constructor(state) {
    super("weather-view", state);
    this.content = document.getElementById("weather-content");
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

      const cacheKey = this.state.cacheKey(
        "weather",
        this.state.selectedCountryCode,
        this.state.selectedCity,
      );
      const weather =
        this.state.getCache(cacheKey) ||
        this.state.setCache(
          cacheKey,
          await ApiService.getWeather(geo.lat, geo.lon),
        );

      this._render(weather);
    } catch (err) {
      console.error(err);
      this.content.innerHTML = `
        <div class="empty-state">
          <div class="empty-icon"><i class="fa-solid fa-cloud-exclamation"></i></div>
          <h3>Weather Unavailable</h3>
          <p>We couldn't fetch the forecast for this destination.</p>
        </div>`;
    }
  }

  _render(weather) {
    const current = weather.current;
    const daily = weather.daily;
    const hourly = weather.hourly;
    const now = describeWeather(current.weather_code);

    const todayIndex = 0;
    const highLow = {
      high: Math.round(daily.temperature_2m_max[todayIndex]),
      low: Math.round(daily.temperature_2m_min[todayIndex]),
    };

    this.content.innerHTML = `
      <div class="weather-hero-card ${now.hero}">
        <div class="weather-location">
          <i class="fa-solid fa-location-dot"></i>
          <span>${this.state.selectedCity}</span>
          <span class="weather-time">${new Date().toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric", year: "numeric" })}</span>
        </div>
        <div class="weather-hero-main">
          <div class="weather-hero-left">
            <div class="weather-hero-icon"><i class="fa-solid ${now.icon}"></i></div>
            <div class="weather-hero-temp">
              <span class="temp-value">${Math.round(current.temperature_2m)}</span>
              <span class="temp-unit">°C</span>
            </div>
          </div>
          <div class="weather-hero-right">
            <div class="weather-condition">${now.text}</div>
            <div class="weather-feels">Feels like ${Math.round(current.apparent_temperature)}°C</div>
            <div class="weather-high-low">
              <span class="high"><i class="fa-solid fa-arrow-up"></i> ${highLow.high}°</span>
              <span class="low"><i class="fa-solid fa-arrow-down"></i> ${highLow.low}°</span>
            </div>
          </div>
        </div>
      </div>

      <div class="weather-details-grid">
        <div class="weather-detail-card">
          <div class="detail-icon humidity"><i class="fa-solid fa-droplet"></i></div>
          <div class="detail-info"><span class="detail-label">Humidity</span><span class="detail-value">${Math.round(current.relative_humidity_2m)}%</span></div>
        </div>
        <div class="weather-detail-card">
          <div class="detail-icon wind"><i class="fa-solid fa-wind"></i></div>
          <div class="detail-info"><span class="detail-label">Wind</span><span class="detail-value">${Math.round(current.wind_speed_10m)} km/h</span></div>
        </div>
        <div class="weather-detail-card">
          <div class="detail-icon uv"><i class="fa-solid fa-sun"></i></div>
          <div class="detail-info">
            <span class="detail-label">UV Index</span>
            <span class="detail-value">${Math.round(daily.uv_index_max?.[0] ?? 0)}</span>
            <span class="uv-level ${uvLevel(daily.uv_index_max?.[0]).cls}">${uvLevel(daily.uv_index_max?.[0]).label}</span>
          </div>
        </div>
        <div class="weather-detail-card">
          <div class="detail-icon precip"><i class="fa-solid fa-cloud-rain"></i></div>
          <div class="detail-info"><span class="detail-label">Precipitation</span><span class="detail-value">${Math.round(daily.precipitation_probability_max?.[0] ?? 0)}%</span></div>
        </div>
      </div>

      <div class="weather-section">
        <h3 class="weather-section-title"><i class="fa-solid fa-clock"></i> Hourly Forecast</h3>
        <div class="hourly-scroll">${this._hourly(hourly, current.time)}</div>
      </div>

      <div class="weather-section">
        <h3 class="weather-section-title"><i class="fa-solid fa-calendar-week"></i> 7-Day Forecast</h3>
        <div class="forecast-list">${this._forecast(daily)}</div>
      </div>
    `;
  }

  _hourly(hourly, currentTimeIso) {
    // hourly.time entries look like "2026-07-05T14:00" - match on the hour, ignoring minutes.
    const currentHourPrefix = (currentTimeIso || "").slice(0, 13);
    let startIndex = hourly.time.findIndex(
      (t) => t.slice(0, 13) === currentHourPrefix,
    );
    if (startIndex === -1) startIndex = 0;

    return hourly.time
      .slice(startIndex, startIndex + 8)
      .map((time, i) => {
        const idx = startIndex + i;
        const info = describeWeather(hourly.weather_code[idx]);
        const hourLabel =
          i === 0
            ? "Now"
            : new Date(time).toLocaleTimeString("en-US", { hour: "numeric" });
        return `
          <div class="hourly-item ${i === 0 ? "now" : ""}">
            <span class="hourly-time">${hourLabel}</span>
            <div class="hourly-icon"><i class="fa-solid ${info.icon}"></i></div>
            <span class="hourly-temp">${Math.round(hourly.temperature_2m[idx])}°</span>
          </div>`;
      })
      .join("");
  }

  _forecast(daily) {
    return daily.time
      .map((date, i) => {
        const info = describeWeather(daily.weather_code[i]);
        const d = new Date(date);
        const isToday = i === 0;
        const precip = Math.round(
          daily.precipitation_probability_max?.[i] ?? 0,
        );
        return `
          <div class="forecast-day ${isToday ? "today" : ""}">
            <div class="forecast-day-name">
              <span class="day-label">${isToday ? "Today" : d.toLocaleDateString("en-US", { weekday: "short" })}</span>
              <span class="day-date">${d.toLocaleDateString("en-US", { day: "numeric", month: "short" })}</span>
            </div>
            <div class="forecast-icon"><i class="fa-solid ${info.icon}"></i></div>
            <div class="forecast-temps">
              <span class="temp-max">${Math.round(daily.temperature_2m_max[i])}°</span>
              <span class="temp-min">${Math.round(daily.temperature_2m_min[i])}°</span>
            </div>
            <div class="forecast-precip">${precip > 5 ? `<i class="fa-solid fa-droplet"></i><span>${precip}%</span>` : ""}</div>
          </div>`;
      })
      .join("");
  }
}

