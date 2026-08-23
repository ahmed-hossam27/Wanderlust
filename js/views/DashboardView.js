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
    this.countrySelect.addEventListener("change", () =>
      this._onCountryPicked(),
    );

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
      .forEach((opt) =>
        opt.classList.toggle("selected", opt.dataset.code === code),
      );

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
  }

  _updateSavedStat() {
    const count = StorageService.getAll().length;
    document.getElementById("stat-saved").textContent = count;
  }
}
