import { BaseView } from "./BaseView.js";
import { ApiService } from "../services/ApiService.js";
import { UIService } from "../services/UIService.js";
import { StorageService } from "../services/StorageService.js";

/* =====================================================
   DashboardView
   - Populates the country/city/year selects
   - Handles "Explore" + "clear selection"
   - Renders the stats cards + full country info panel
   ===================================================== */

export function flagEmoji(code) {
  return code
    .toUpperCase()
    .replace(/./g, (c) => String.fromCodePoint(127397 + c.charCodeAt(0)));
}

export class DashboardView extends BaseView {
  constructor(state, onSelectionChanged) {
    super("dashboard-view", state);
    this.onSelectionChanged = onSelectionChanged;

    this.countrySelect = document.getElementById("global-country"); // hidden input holding the code
    this.citySelect = document.getElementById("global-city");
    this.yearSelect = document.getElementById("global-year");
    this.searchBtn = document.getElementById("global-search-btn");
    this.clearBtn = document.getElementById("clear-selection-btn");
    this.selectedBox = document.getElementById("selected-destination");

    // Custom searchable country dropdown (replaces the old <select>)
    this.countryWrapper = document.getElementById("global-country-wrapper");
    this.countryTrigger = document.getElementById("global-country-trigger");
    this.countryDropdown = document.getElementById("global-country-dropdown");
    this.countrySearchInput = document.getElementById("global-country-search");
    this.countryOptionsBox = document.getElementById("global-country-options");

    this._bindStaticEvents();
  }

  _bindStaticEvents() {
    this.searchBtn.addEventListener("click", () => this._applySelection());

    this.clearBtn.addEventListener("click", () => {
      this.selectedBox.classList.add("hidden");
    });

    // Years: current year + next 2
    const currentYear = new Date().getFullYear();
    this.yearSelect.innerHTML = [currentYear, currentYear + 1, currentYear + 2]
      .map((y) => `<option value="${y}">${y}</option>`)
      .join("");

    window.addEventListener("plans:changed", () => this._updateSavedStat());

    // React whenever the hidden #global-country input's value changes
    // (fired manually by _selectCountryInUI below).
    this.countrySelect.addEventListener("change", () => this._onCountryPicked());

    // --- Custom country dropdown wiring ---
    this.countryTrigger.addEventListener("click", () =>
      this._toggleCountryDropdown(),
    );
    this.countryTrigger.addEventListener("keydown", (e) => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        this._toggleCountryDropdown();
      }
      if (e.key === "Escape") this._closeCountryDropdown();
    });

    this.countrySearchInput.addEventListener("input", () => {
      const term = this.countrySearchInput.value.trim().toLowerCase();
      const filtered = this.state.countries.filter(
        (c) =>
          c.name.toLowerCase().includes(term) ||
          c.countryCode.toLowerCase().includes(term),
      );
      this._renderCountryOptions(filtered);
    });

    // Close the dropdown on any click outside of it.
    document.addEventListener("click", (e) => {
      if (this.countryWrapper && !this.countryWrapper.contains(e.target)) {
        this._closeCountryDropdown();
      }
    });
  }

  /* ---------------- Custom country dropdown helpers ---------------- */

  _toggleCountryDropdown() {
    if (this.countryDropdown.classList.contains("open")) {
      this._closeCountryDropdown();
    } else {
      this._openCountryDropdown();
    }
  }

  _openCountryDropdown() {
    this.countryTrigger.classList.add("open");
    this.countryDropdown.classList.add("open");
    this.countrySearchInput.value = "";
    this._renderCountryOptions(this.state.countries);
    setTimeout(() => this.countrySearchInput.focus(), 50);
  }

  _closeCountryDropdown() {
    this.countryTrigger.classList.remove("open");
    this.countryDropdown.classList.remove("open");
  }

  /** Renders the list of <div class="custom-select-option"> rows and wires their clicks. */
  _renderCountryOptions(countries) {
    if (!countries.length) {
      this.countryOptionsBox.innerHTML = `<div class="custom-select-option no-results">No countries found</div>`;
      return;
    }

    this.countryOptionsBox.innerHTML = countries
      .map(
        (c) => `
        <div class="custom-select-option ${c.countryCode === this.countrySelect.value ? "selected" : ""}" data-code="${c.countryCode}">
          <img class="flag-img" src="${ApiService.flagUrl(c.countryCode, 40)}" alt="${c.name}">
          <span class="country-name">${c.name}</span>
          <span class="country-code">${c.countryCode}</span>
        </div>`,
      )
      .join("");

    this.countryOptionsBox
      .querySelectorAll(".custom-select-option[data-code]")
      .forEach((opt) => {
        opt.addEventListener("click", () => {
          this._selectCountryInUI(opt.dataset.code, true);
          this._closeCountryDropdown();
        });
      });
  }

  /**
   * Updates the hidden input + the trigger's flag/text, and (optionally)
   * fires a "change" event so the existing _onCountryPicked() flow runs -
   * exactly like a native <select> firing "change" when the user picks
   * a new option.
   */
  _selectCountryInUI(code, fireChange) {
    const country = this.state.countries.find((c) => c.countryCode === code);
    if (!country) return;

    this.countrySelect.value = code;

    const flagBox = this.countryTrigger.querySelector(".flag");
    const textBox = this.countryTrigger.querySelector(".selected-text");
    flagBox.innerHTML = `<img src="${ApiService.flagUrl(code, 40)}" alt="${country.name}">`;
    textBox.textContent = country.name;
    textBox.classList.remove("placeholder");

    this.countryOptionsBox
      .querySelectorAll(".custom-select-option")
      .forEach((opt) => opt.classList.toggle("selected", opt.dataset.code === code));

    if (fireChange) {
      this.countrySelect.dispatchEvent(new Event("change"));
    }
  }

  async populateCountries() {
    if (this.state.countries.length) return; // already loaded once

    try {
      const countries = await ApiService.getAvailableCountries();
      this.state.countries = countries.sort((a, b) =>
        a.name.localeCompare(b.name),
      );

      this._renderCountryOptions(this.state.countries);
      // Reflect the default selection (EG, from the hidden input's initial
      // value in the HTML) in the trigger's flag/text right away.
      this._selectCountryInUI(this.state.selectedCountryCode, false);

      document.getElementById("stat-countries").textContent =
        `${this.state.countries.length}+`;

      // preload the default (Egypt) city dropdown
      await this._onCountryPicked(true);
    } catch (err) {
      console.error(err);
      UIService.toast("Could not load the country list.", "error");
    }
  }

  async _onCountryPicked(silent = false) {
    const code = this.countrySelect.value;
    if (!code) return;

    const country = this.state.countries.find((c) => c.countryCode === code);

    // 1) Instant, network-free lookup - correct for the vast majority of countries.
    const localCapital = ApiService.getCapitalLocal(code);
    if (localCapital) {
      this.citySelect.innerHTML = `<option value="${localCapital}" selected>${localCapital}</option>`;
      return;
    }

    // 2) Not in our local table - try the live API as a secondary source.
    this.citySelect.innerHTML = `<option value="">Loading...</option>`;
    try {
      const details = await ApiService.getCountryDetails(code);
      const capital = details.capital?.[0];
      if (!capital) throw new Error("No capital in API response");
      this.citySelect.innerHTML = `<option value="${capital}" selected>${capital}</option>`;
    } catch {
      this.citySelect.innerHTML = `<option value="${country.name}" selected>${country.name}</option>`;
    }

    if (!silent) {
      // don't force navigation, just let the user press "Explore"
    }
  }

  _applySelection() {
    const code = this.countrySelect.value;
    const country = this.state.countries.find((c) => c.countryCode === code);
    const city = this.citySelect.value;
    const year = this.yearSelect.value;

    if (!code || !city) {
      UIService.toast("Please choose a country and city first.", "error");
      return;
    }

    this.state.setSelection({ code, name: country?.name || code, city });
    this.state.setYear(year);

    this.selectedBox.classList.remove("hidden");
    document.getElementById("selected-country-flag").src =
      this.state.selectedFlag;
    document.getElementById("selected-country-name").textContent =
      this.state.selectedCountryName;
    document.getElementById("selected-city-name").textContent = `• ${city}`;

    this.onSelectionChanged?.();
    this.load();
  }

  async load() {
    this._updateSavedStat();
    await this._loadCountryInfo();
  }

  async _loadCountryInfo() {
    const panel = document.getElementById("dashboard-country-info");
    panel.innerHTML = `
      <div class="country-info-loading">
        <i class="fa-solid fa-spinner fa-spin"></i>
        <p>Loading country information...</p>
      </div>`;

    // Holidays count doesn't depend on restcountries.com - fetch it independently
    // so it still works even if the info panel below fails.
    let holidaysCount = 0;
    try {
      const holidaysCacheKey = this.state.cacheKey(
        "holidays",
        this.state.selectedCountryCode,
        this.state.selectedYear,
      );
      const holidays =
        this.state.getCache(holidaysCacheKey) ||
        this.state.setCache(
          holidaysCacheKey,
          await ApiService.getPublicHolidays(
            this.state.selectedYear,
            this.state.selectedCountryCode,
          ),
        );
      holidaysCount = holidays.length;
    } catch {
      /* some small countries have no holiday data - that's fine */
    }
    document.getElementById("stat-holidays").textContent = holidaysCount;
    document.getElementById("stat-events").textContent = "500+";

    // Local clock uses resolveLocation (local table first, network only as
    // a last resort) so it keeps working even when restcountries.com or any
    // location-lookup API is blocked on the user's network.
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
      this._clockTimezone = geo.timezone;
    } catch {
      this._clockTimezone = null;
    }

    try {
      const cacheKey = this.state.cacheKey(
        "country",
        this.state.selectedCountryCode,
      );
      const details =
        this.state.getCache(cacheKey) ||
        this.state.setCache(
          cacheKey,
          await ApiService.getCountryDetails(this.state.selectedCountryCode),
        );
      this.state.countryDetails = details;

      this._renderCountryInfo(details);
      this._startLocalClock(this._clockTimezone || details.timezones?.[0]);
    } catch (err) {
      console.error(err);
      panel.innerHTML = `
        <div class="country-info-placeholder">
          <div class="placeholder-icon error"><i class="fa-solid fa-triangle-exclamation"></i></div>
          <p>Couldn't load full country details right now (the flags/population/currency card), but Holidays, Weather, Events and Sun Times still work normally.</p>
        </div>`;
      // Still start the clock even without the full info panel, if geocoding succeeded.
      if (this._clockTimezone) this._startLocalClock(this._clockTimezone);
    }
  }


  _renderCountryInfo(d) {
    const panel = document.getElementById("dashboard-country-info");
    const currencyEntries = Object.values(d.currencies || {});
    const languageEntries = Object.values(d.languages || {});
    const callingCode = d.idd?.root
      ? `${d.idd.root}${d.idd.suffixes?.[0] || ""}`
      : "N/A";

    panel.innerHTML = `
      <div class="dashboard-country-header">
        <img src="${d.flags?.png}" alt="${d.name.common}" class="dashboard-country-flag">
        <div class="dashboard-country-title">
          <h3>${d.name.common}</h3>
          <p class="official-name">${d.name.official}</p>
          <span class="region"><i class="fa-solid fa-location-dot"></i> ${d.region || "-"} ${d.subregion ? "• " + d.subregion : ""}</span>
        </div>
      </div>

      <div class="dashboard-local-time">
        <div class="local-time-display">
          <i class="fa-solid fa-clock"></i>
          <span class="local-time-value" id="country-local-time">--:--:--</span>
          <span class="local-time-zone">${d.timezones?.[0] || ""}</span>
        </div>
      </div>

      <div class="dashboard-country-grid">
        <div class="dashboard-country-detail">
          <i class="fa-solid fa-building-columns"></i>
          <span class="label">Capital</span>
          <span class="value">${d.capital?.[0] || "N/A"}</span>
        </div>
        <div class="dashboard-country-detail">
          <i class="fa-solid fa-users"></i>
          <span class="label">Population</span>
          <span class="value">${d.population?.toLocaleString() || "N/A"}</span>
        </div>
        <div class="dashboard-country-detail">
          <i class="fa-solid fa-ruler-combined"></i>
          <span class="label">Area</span>
          <span class="value">${d.area ? d.area.toLocaleString() + " km²" : "N/A"}</span>
        </div>
        <div class="dashboard-country-detail">
          <i class="fa-solid fa-globe"></i>
          <span class="label">Continent</span>
          <span class="value">${d.continents?.[0] || d.region || "N/A"}</span>
        </div>
        <div class="dashboard-country-detail">
          <i class="fa-solid fa-phone"></i>
          <span class="label">Calling Code</span>
          <span class="value">${callingCode}</span>
        </div>
        <div class="dashboard-country-detail">
          <i class="fa-solid fa-car"></i>
          <span class="label">Driving Side</span>
          <span class="value">${d.car?.side ? d.car.side[0].toUpperCase() + d.car.side.slice(1) : "N/A"}</span>
        </div>
        <div class="dashboard-country-detail">
          <i class="fa-solid fa-calendar-week"></i>
          <span class="label">Week Starts</span>
          <span class="value">${d.startOfWeek ? d.startOfWeek[0].toUpperCase() + d.startOfWeek.slice(1) : "Monday"}</span>
        </div>
      </div>

      <div class="dashboard-country-extras">
        <div class="dashboard-country-extra">
          <h4><i class="fa-solid fa-coins"></i> Currency</h4>
          <div class="extra-tags">
            ${currencyEntries.map((c) => `<span class="extra-tag">${c.name} (${c.symbol || ""})</span>`).join("") || `<span class="extra-tag">N/A</span>`}
          </div>
        </div>
        <div class="dashboard-country-extra">
          <h4><i class="fa-solid fa-language"></i> Languages</h4>
          <div class="extra-tags">
            ${languageEntries.map((l) => `<span class="extra-tag">${l}</span>`).join("") || `<span class="extra-tag">N/A</span>`}
          </div>
        </div>
        <div class="dashboard-country-extra">
          <h4><i class="fa-solid fa-map-location-dot"></i> Neighbors</h4>
          <div class="extra-tags">
            ${
              (d.borders || [])
                .map(
                  (code) =>
                    `<span class="extra-tag border-tag" data-code="${code}">${code}</span>`,
                )
                .join("") || `<span class="extra-tag">Island nation</span>`
            }
          </div>
        </div>
      </div>

      <div class="dashboard-country-actions">
        <a href="https://www.google.com/maps/place/${encodeURIComponent(d.name.common)}" target="_blank" class="btn-map-link">
          <i class="fa-solid fa-map"></i> View on Google Maps
        </a>
      </div>
    `;

    panel.querySelectorAll(".border-tag[data-code]").forEach((tag) => {
      tag.addEventListener("click", async () => {
        const code = tag.dataset.code;
        try {
          const details = await ApiService.getCountryDetails(code);
          this.state.setSelection({
            code,
            name: details.name.common,
            city: details.capital?.[0] || details.name.common,
          });
          this.countrySelect.value = code;
          // Keep the custom dropdown trigger in sync even if this neighbor
          // isn't in Nager's country list (fall back to the REST Countries name).
          const flagBox = this.countryTrigger.querySelector(".flag");
          const textBox = this.countryTrigger.querySelector(".selected-text");
          flagBox.innerHTML = `<img src="${ApiService.flagUrl(code, 40)}" alt="${details.name.common}">`;
          textBox.textContent = details.name.common;
          textBox.classList.remove("placeholder");
          this.countryOptionsBox
            .querySelectorAll(".custom-select-option")
            .forEach((opt) => opt.classList.toggle("selected", opt.dataset.code === code));

          this.citySelect.innerHTML = `<option value="${details.capital?.[0]}" selected>${details.capital?.[0]}</option>`;
          document.getElementById("selected-country-flag").src =
            this.state.selectedFlag;
          document.getElementById("selected-country-name").textContent =
            this.state.selectedCountryName;
          document.getElementById("selected-city-name").textContent =
            `• ${this.state.selectedCity}`;
          this.selectedBox.classList.remove("hidden");
          this.onSelectionChanged?.();
          this.load();
        } catch {
          UIService.toast("Could not load that neighboring country.", "error");
        }
      });
    });
  }

  _startLocalClock(timezoneOrOffsetLabel) {
    clearInterval(this._clockInterval);

    let offsetMinutes = 0;
    const isIana = timezoneOrOffsetLabel && timezoneOrOffsetLabel.includes("/");
    if (isIana) {
      offsetMinutes = ApiService.getUtcOffsetMinutes(timezoneOrOffsetLabel);
    } else {
      const match = /UTC([+-]\d{2}):(\d{2})/.exec(timezoneOrOffsetLabel || "");
      offsetMinutes = match
        ? parseInt(match[1], 10) * 60 +
          (match[1][0] === "-" ? -1 : 1) * parseInt(match[2], 10)
        : 0;
    }

    const tick = () => {
      const el = document.getElementById("country-local-time");
      if (!el) return clearInterval(this._clockInterval);
      const now = new Date();
      const localMs =
        now.getTime() + now.getTimezoneOffset() * 60000 + offsetMinutes * 60000;
      const local = new Date(localMs);
      el.textContent = local.toLocaleTimeString("en-US", {
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
      });
    };
    tick();
    this._clockInterval = setInterval(tick, 1000);
  }

  _updateSavedStat() {
    const count = StorageService.getAll().length;
    document.getElementById("stat-saved").textContent = count;
  }
}

