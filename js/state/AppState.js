/* =====================================================
   AppState
   Singleton holding the data shared between views:
   - the list of available countries
   - the current selection (country / city / year)
   - a small cache so switching views doesn't re-fetch
   ===================================================== */

export class AppState {
  static #instance;

  constructor() {
    if (AppState.#instance) return AppState.#instance;

    this.countries = []; // [{ code, name }]
    this.countryDetails = null; // full REST Countries record for selectedCountry
    this.selectedCountryCode = "EG";
    this.selectedCountryName = "Egypt";
    this.selectedCity = "Cairo";
    this.selectedYear = new Date().getFullYear();

    // simple per-country cache to avoid refetching when the user
    // flips between views for the same selection
    this.cache = {};

    AppState.#instance = this;
  }

  static getInstance() {
    return AppState.#instance || new AppState();
  }

  get selectedFlag() {
    return `https://flagcdn.com/w80/${this.selectedCountryCode.toLowerCase()}.png`;
  }

  setSelection({ code, name, city }) {
    this.selectedCountryCode = code;
    this.selectedCountryName = name;
    this.selectedCity = city;
    this.countryDetails = null;
    // clear the cache entries for the previous country's derived data
    this.cache = {};
  }

  setYear(year) {
    this.selectedYear = Number(year);
  }

  cacheKey(...parts) {
    return parts.join("|");
  }

  getCache(key) {
    return this.cache[key];
  }

  setCache(key, value) {
    this.cache[key] = value;
    return value;
  }
}

