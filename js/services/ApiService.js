/* =====================================================
   ApiService
   Every network call the app makes lives here, grouped
   by provider. Views never call fetch() directly - they
   always go through ApiService so error handling / base
   urls stay in one place.
   ===================================================== */

export class ApiService {
  static NAGER = "https://date.nager.at/api/v3";
  static REST_COUNTRIES = "https://restcountries.com/v3.1";
  static GEOCODING = "https://geocoding-api.open-meteo.com/v1/search";
  static OPEN_METEO = "https://api.open-meteo.com/v1/forecast";
  static SUNRISE_SUNSET = "https://api.sunrise-sunset.org/json";
  static EXCHANGE_RATE = "https://open.er-api.com/v6/latest";
  static TICKETMASTER = "https://app.ticketmaster.com/discovery/v2/events.json";
  // Replace with a real key from https://developer.ticketmaster.com to get live events.
  // Until then getEvents() automatically falls back to realistic mock data.
  static TICKETMASTER_KEY = "REPLACE_WITH_YOUR_TICKETMASTER_KEY";

  /**
   * Generic fetch wrapper used by every method below.
   * FIX: now supports automatic retries + a request timeout, so a single
   * flaky/slow response (rate limiting, cold start, weak connection...)
   * doesn't immediately show up as a hard "Failed to fetch" error.
   */
  static async _getJSON(url, { retries = 1, timeout = 8000 } = {}) {
    for (let attempt = 0; attempt <= retries; attempt++) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), timeout);
      try {
        const res = await fetch(url, { signal: controller.signal });
        clearTimeout(timer);
        if (!res.ok) throw new Error(`Request failed (${res.status}): ${url}`);
        return await res.json();
      } catch (err) {
        clearTimeout(timer);
        if (attempt === retries) throw err;
        // small backoff before retrying (600ms, then 1200ms, ...)
        await new Promise((r) => setTimeout(r, 600 * (attempt + 1)));
      }
    }
  }

  /* ------------------------- Nager.Date ------------------------- */

  /** [{ countryCode, name }] for every supported country */
  static async getAvailableCountries() {
    return ApiService._getJSON(`${ApiService.NAGER}/AvailableCountries`);
  }

  /** [{ date, localName, name, ... }] public holidays for a given year/country */
  static async getPublicHolidays(year, countryCode) {
    return ApiService._getJSON(
      `${ApiService.NAGER}/PublicHolidays/${year}/${countryCode}`,
    );
  }

  /** [{ startDate, endDate, dayCount, needBridgeDay }] */
  static async getLongWeekends(year, countryCode) {
    return ApiService._getJSON(
      `${ApiService.NAGER}/LongWeekend/${year}/${countryCode}`,
    );
  }

  /* ------------------------- REST Countries ------------------------- */

  /**
   * Full country record (population, capital, currencies, flags, borders...)
   * FIX: restcountries.com can occasionally be unreachable / rate-limit /
   * get blocked by local network conditions, which the browser reports as
   * a generic "CORS" / "Failed to fetch" error even though the API itself
   * supports CORS fine. We now:
   *   1) try the direct call (with 1 automatic retry via _getJSON), then
   *   2) if that still fails, fall back to a public CORS proxy that
   *      fetches the same URL from a different server/IP.
   */
  static async getCountryDetails(countryCode) {
    const directUrl = `${ApiService.REST_COUNTRIES}/alpha/${countryCode}`;

    // restcountries.com currently isn't sending CORS headers reliably, so we
    // go straight through proxies instead of wasting time on a direct call
    // that's very likely to fail with a browser-level CORS error.
    const proxies = [
      `https://corsproxy.io/?url=${encodeURIComponent(directUrl)}`,
      `https://api.allorigins.win/raw?url=${encodeURIComponent(directUrl)}`,
      `https://api.codetabs.com/v1/proxy?quest=${encodeURIComponent(directUrl)}`,
    ];

    let lastErr;
    for (const proxyUrl of proxies) {
      try {
        const data = await ApiService._getJSON(proxyUrl, {
          retries: 0,
          timeout: 12000,
        });
        const record = Array.isArray(data) ? data[0] : data;
        // Some proxies return 200 OK with an error page / empty object
        // instead of throwing, so we validate the shape we actually need
        // before trusting it - otherwise we'd hand the view a malformed
        // record and it would crash instead of falling back cleanly.
        if (!record || !record.name || !record.name.common) {
          throw new Error(`Malformed response from proxy: ${proxyUrl}`);
        }
        return record;
      } catch (err) {
        lastErr = err;
        console.warn(`Proxy failed (${proxyUrl}):`, err.message);
      }
    }

    throw (
      lastErr ?? new Error(`Could not load country details for ${countryCode}`)
    );
  }

  /** Look several countries up in one call (used to label border codes) */
  static async getCountriesByCodes(codes) {
    if (!codes || !codes.length) return [];
    return ApiService._getJSON(
      `${ApiService.REST_COUNTRIES}/alpha?codes=${codes.join(",")}`,
    );
  }

  /* ------------------------- Geocoding (Open-Meteo) ------------------------- */

  /**
   * Looks up latitude/longitude/IANA timezone for a city name using
   * Open-Meteo's own geocoding service - a completely different domain
   * from restcountries.com. Weather and Sun Times use this instead of
   * getCountryDetails(), so they keep working even when restcountries.com
   * is blocked/unreachable on the user's network.
   */
  static async getCoordinates(cityName, countryName = "") {
    const params = new URLSearchParams({
      name: cityName,
      count: 5,
      language: "en",
      format: "json",
    });
    const data = await ApiService._getJSON(
      `${ApiService.GEOCODING}?${params.toString()}`,
    );
    const results = data.results || [];
    if (!results.length) {
      throw new Error(`No geocoding match found for "${cityName}"`);
    }
    // Prefer a result whose country name matches, when we have one to check against.
    const best =
      (countryName &&
        results.find(
          (r) => r.country?.toLowerCase() === countryName.toLowerCase(),
        )) ||
      results[0];

    return {
      lat: best.latitude,
      lon: best.longitude,
      timezone: best.timezone, // IANA zone, e.g. "Africa/Cairo"
      resolvedName: best.name,
      country: best.country,
    };
  }

  /**
   * Current UTC offset (in minutes) for an IANA timezone, computed with the
   * Intl API - no network call, and correctly handles daylight saving time.
   */
  static getUtcOffsetMinutes(ianaTimeZone) {
    if (!ianaTimeZone) return 0;
    try {
      const now = new Date();
      const utcDate = new Date(
        now.toLocaleString("en-US", { timeZone: "UTC" }),
      );
      const tzDate = new Date(
        now.toLocaleString("en-US", { timeZone: ianaTimeZone }),
      );
      return Math.round((tzDate - utcDate) / 60000);
    } catch {
      return 0;
    }
  }

  /* ------------------------- Open-Meteo (weather) ------------------------- */

  static async getWeather(lat, lon) {
    const params = new URLSearchParams({
      latitude: lat,
      longitude: lon,
      current:
        "temperature_2m,relative_humidity_2m,apparent_temperature,wind_speed_10m,weather_code,precipitation",
      hourly: "temperature_2m,weather_code,precipitation_probability",
      daily:
        "temperature_2m_max,temperature_2m_min,weather_code,precipitation_probability_max,uv_index_max",
      timezone: "auto",
      forecast_days: "7",
    });
    return ApiService._getJSON(`${ApiService.OPEN_METEO}?${params.toString()}`);
  }

  /* ------------------------- Sunrise-Sunset ------------------------- */

  static async getSunTimes(lat, lon, date) {
    const params = new URLSearchParams({ lat, lng: lon, date, formatted: "0" });
    const data = await ApiService._getJSON(
      `${ApiService.SUNRISE_SUNSET}?${params.toString()}`,
    );
    return data.results;
  }

  /* ------------------------- Currency ------------------------- */

  /** Rates object keyed by currency code, always relative to `base` */
  static async getExchangeRates(base = "USD") {
    const data = await ApiService._getJSON(
      `${ApiService.EXCHANGE_RATE}/${base}`,
    );
    return data.rates || data.conversion_rates || {};
  }

  /* ------------------------- Events (Ticketmaster + mock fallback) ------------------------- */

  static async getEvents(countryCode, city) {
    try {
      if (
        !ApiService.TICKETMASTER_KEY ||
        ApiService.TICKETMASTER_KEY.startsWith("REPLACE")
      ) {
        throw new Error("No Ticketmaster API key configured - using mock data");
      }
      const params = new URLSearchParams({
        apikey: ApiService.TICKETMASTER_KEY,
        countryCode,
        city,
        size: "12",
      });
      const data = await ApiService._getJSON(
        `${ApiService.TICKETMASTER}?${params.toString()}`,
      );
      const events = data?._embedded?.events || [];
      if (!events.length)
        throw new Error("Ticketmaster returned no events - using mock data");

      return events.map((e) => ({
        id: e.id,
        name: e.name,
        date: e.dates?.start?.localDate,
        time: e.dates?.start?.localTime,
        venue: e._embedded?.venues?.[0]?.name || city,
        city,
        category: e.classifications?.[0]?.segment?.name || "Other",
        image: e.images?.[0]?.url,
        url: e.url,
        priceMin: e.priceRanges?.[0]?.min,
        currency: e.priceRanges?.[0]?.currency,
      }));
    } catch (err) {
      console.warn("Falling back to mock events:", err.message);
      return ApiService._mockEvents(city);
    }
  }

  static _mockEvents(city) {
    const templates = [
      {
        title: "Jazz Night Live",
        category: "Music",
        badge: "music",
        img: "1493225457124-a3eb161ffa5f",
        venue: "Opera House",
      },
      {
        title: "Football Match",
        category: "Sports",
        badge: "sports",
        img: "1461896836934-ffe607ba8211",
        venue: "City Stadium",
      },
      {
        title: "Theatre Play",
        category: "Arts",
        badge: "arts",
        img: "1507676184212-d03ab07a01bf",
        venue: "Cultural Center",
      },
      {
        title: "Symphony Orchestra",
        category: "Music",
        badge: "music",
        img: "1514320291840-2e0a9bf2a9ae",
        venue: "Opera House",
      },
      {
        title: "Stand-up Comedy Night",
        category: "Arts",
        badge: "arts",
        img: "1585699324551-f6c309eedeca",
        venue: "Downtown Theatre",
      },
      {
        title: "International Marathon",
        category: "Sports",
        badge: "sports",
        img: "1571008887538-b36bb32f4571",
        venue: "City Center",
      },
    ];

    const today = new Date();
    return templates.map((t, i) => {
      const date = new Date(today);
      date.setDate(date.getDate() + (i + 1) * 8);
      return {
        id: `mock-${city}-${i}`,
        name: `${t.title} in ${city}`,
        date: date.toISOString().slice(0, 10),
        time: "20:00:00",
        venue: `${t.venue}, ${city}`,
        city,
        category: t.category,
        badge: t.badge,
        image: `https://images.unsplash.com/photo-${t.img}?w=400&h=200&fit=crop`,
        url: "#",
        priceMin: 15 + i * 5,
        currency: "USD",
        isMock: true,
      };
    });
  }

  /* ------------------------- Flags ------------------------- */

  static flagUrl(countryCode, width = 80) {
    return `https://flagcdn.com/w${width}/${countryCode.toLowerCase()}.png`;
  }

  /* ------------------------- Local capitals fallback ------------------------- */
  /**
   * Bundled capital-city names, used instead of restcountries.com whenever
   * possible. This means the City field is always correct even when that
   * API is blocked/unreachable on the user's network - no network call
   * needed at all for this common case. Also includes lat/lon + IANA
   * timezone so Weather and Sun Times don't need ANY location-lookup
   * network call either - only the actual weather/sun-times endpoints
   * themselves are required.
   */
  static LOCATIONS = {
    AD: ["Andorra la Vella", 42.51, 1.52, "Europe/Andorra"],
    AE: ["Abu Dhabi", 24.47, 54.37, "Asia/Dubai"],
    AF: ["Kabul", 34.53, 69.17, "Asia/Kabul"],
    AL: ["Tirana", 41.33, 19.82, "Europe/Tirane"],
    AM: ["Yerevan", 40.18, 44.51, "Asia/Yerevan"],
    AO: ["Luanda", -8.84, 13.23, "Africa/Luanda"],
    AR: ["Buenos Aires", -34.6, -58.38, "America/Argentina/Buenos_Aires"],
    AT: ["Vienna", 48.21, 16.37, "Europe/Vienna"],
    AU: ["Canberra", -35.28, 149.13, "Australia/Sydney"],
    AX: ["Mariehamn", 60.1, 19.95, "Europe/Mariehamn"],
    AZ: ["Baku", 40.41, 49.87, "Asia/Baku"],
    BA: ["Sarajevo", 43.86, 18.41, "Europe/Sarajevo"],
    BB: ["Bridgetown", 13.1, -59.62, "America/Barbados"],
    BD: ["Dhaka", 23.81, 90.41, "Asia/Dhaka"],
    BE: ["Brussels", 50.85, 4.35, "Europe/Brussels"],
    BG: ["Sofia", 42.7, 23.32, "Europe/Sofia"],
    BH: ["Manama", 26.23, 50.59, "Asia/Bahrain"],
    BJ: ["Porto-Novo", 6.5, 2.6, "Africa/Porto-Novo"],
    BN: ["Bandar Seri Begawan", 4.94, 114.95, "Asia/Brunei"],
    BO: ["Sucre", -19.03, -65.26, "America/La_Paz"],
    BR: ["Brasília", -15.79, -47.88, "America/Sao_Paulo"],
    BS: ["Nassau", 25.06, -77.35, "America/Nassau"],
    BW: ["Gaborone", -24.63, 25.9, "Africa/Gaborone"],
    BY: ["Minsk", 53.9, 27.57, "Europe/Minsk"],
    BZ: ["Belmopan", 17.25, -88.77, "America/Belize"],
    CA: ["Ottawa", 45.42, -75.7, "America/Toronto"],
    CH: ["Bern", 46.95, 7.45, "Europe/Zurich"],
    CI: ["Yamoussoukro", 6.83, -5.28, "Africa/Abidjan"],
    CL: ["Santiago", -33.45, -70.65, "America/Santiago"],
    CM: ["Yaoundé", 3.87, 11.52, "Africa/Douala"],
    CN: ["Beijing", 39.9, 116.41, "Asia/Shanghai"],
    CO: ["Bogotá", 4.71, -74.07, "America/Bogota"],
    CR: ["San José", 9.93, -84.09, "America/Costa_Rica"],
    CU: ["Havana", 23.11, -82.37, "America/Havana"],
    CY: ["Nicosia", 35.19, 33.38, "Asia/Nicosia"],
    CZ: ["Prague", 50.08, 14.44, "Europe/Prague"],
    DE: ["Berlin", 52.52, 13.4, "Europe/Berlin"],
    DJ: ["Djibouti", 11.59, 43.15, "Africa/Djibouti"],
    DK: ["Copenhagen", 55.68, 12.57, "Europe/Copenhagen"],
    DO: ["Santo Domingo", 18.49, -69.93, "America/Santo_Domingo"],
    DZ: ["Algiers", 36.75, 3.06, "Africa/Algiers"],
    EC: ["Quito", -0.19, -78.47, "America/Guayaquil"],
    EE: ["Tallinn", 59.44, 24.75, "Europe/Tallinn"],
    EG: ["Cairo", 30.04, 31.24, "Africa/Cairo"],
    ES: ["Madrid", 40.42, -3.7, "Europe/Madrid"],
    ET: ["Addis Ababa", 9.03, 38.75, "Africa/Addis_Ababa"],
    FI: ["Helsinki", 60.17, 24.94, "Europe/Helsinki"],
    FJ: ["Suva", -18.14, 178.44, "Pacific/Fiji"],
    FO: ["Tórshavn", 62.01, -6.77, "Atlantic/Faroe"],
    FR: ["Paris", 48.86, 2.35, "Europe/Paris"],
    GA: ["Libreville", 0.42, 9.45, "Africa/Libreville"],
    GB: ["London", 51.51, -0.13, "Europe/London"],
    GD: ["St. George's", 12.06, -61.75, "America/Grenada"],
    GE: ["Tbilisi", 41.72, 44.79, "Asia/Tbilisi"],
    GG: ["St. Peter Port", 49.45, -2.54, "Europe/Guernsey"],
    GH: ["Accra", 5.6, -0.19, "Africa/Accra"],
    GI: ["Gibraltar", 36.14, -5.35, "Europe/Gibraltar"],
    GL: ["Nuuk", 64.18, -51.69, "America/Godthab"],
    GR: ["Athens", 37.98, 23.73, "Europe/Athens"],
    GT: ["Guatemala City", 14.63, -90.51, "America/Guatemala"],
    GU: ["Hagåtña", 13.47, 144.75, "Pacific/Guam"],
    HK: ["Hong Kong", 22.32, 114.17, "Asia/Hong_Kong"],
    HN: ["Tegucigalpa", 14.07, -87.19, "America/Tegucigalpa"],
    HR: ["Zagreb", 45.81, 15.98, "Europe/Zagreb"],
    HT: ["Port-au-Prince", 18.59, -72.31, "America/Port-au-Prince"],
    HU: ["Budapest", 47.5, 19.04, "Europe/Budapest"],
    ID: ["Jakarta", -6.21, 106.85, "Asia/Jakarta"],
    IE: ["Dublin", 53.35, -6.26, "Europe/Dublin"],
    IL: ["Jerusalem", 31.77, 35.21, "Asia/Jerusalem"],
    IM: ["Douglas", 54.15, -4.48, "Europe/Isle_of_Man"],
    IN: ["New Delhi", 28.61, 77.21, "Asia/Kolkata"],
    IQ: ["Baghdad", 33.31, 44.36, "Asia/Baghdad"],
    IR: ["Tehran", 35.69, 51.39, "Asia/Tehran"],
    IS: ["Reykjavík", 64.15, -21.94, "Atlantic/Reykjavik"],
    IT: ["Rome", 41.9, 12.5, "Europe/Rome"],
    JE: ["Saint Helier", 49.19, -2.11, "Europe/Jersey"],
    JM: ["Kingston", 17.97, -76.79, "America/Jamaica"],
    JO: ["Amman", 31.95, 35.93, "Asia/Amman"],
    JP: ["Tokyo", 35.68, 139.65, "Asia/Tokyo"],
    KE: ["Nairobi", -1.29, 36.82, "Africa/Nairobi"],
    KH: ["Phnom Penh", 11.55, 104.92, "Asia/Phnom_Penh"],
    KR: ["Seoul", 37.57, 126.98, "Asia/Seoul"],
    KW: ["Kuwait City", 29.38, 47.98, "Asia/Kuwait"],
    KZ: ["Astana", 51.18, 71.45, "Asia/Almaty"],
    LA: ["Vientiane", 17.97, 102.63, "Asia/Vientiane"],
    LB: ["Beirut", 33.89, 35.5, "Asia/Beirut"],
    LI: ["Vaduz", 47.14, 9.52, "Europe/Vaduz"],
    LK: ["Sri Jayawardenepura Kotte", 6.9, 79.92, "Asia/Colombo"],
    LS: ["Maseru", -29.32, 27.48, "Africa/Maseru"],
    LT: ["Vilnius", 54.69, 25.28, "Europe/Vilnius"],
    LU: ["Luxembourg", 49.61, 6.13, "Europe/Luxembourg"],
    LV: ["Riga", 56.95, 24.11, "Europe/Riga"],
    LY: ["Tripoli", 32.89, 13.19, "Africa/Tripoli"],
    MA: ["Rabat", 34.02, -6.83, "Africa/Casablanca"],
    MC: ["Monaco", 43.74, 7.42, "Europe/Monaco"],
    MD: ["Chișinău", 47.01, 28.86, "Europe/Chisinau"],
    ME: ["Podgorica", 42.44, 19.26, "Europe/Podgorica"],
    MG: ["Antananarivo", -18.88, 47.51, "Indian/Antananarivo"],
    MK: ["Skopje", 42.0, 21.43, "Europe/Skopje"],
    ML: ["Bamako", 12.65, -8.0, "Africa/Bamako"],
    MM: ["Naypyidaw", 19.75, 96.1, "Asia/Yangon"],
    MN: ["Ulaanbaatar", 47.89, 106.91, "Asia/Ulaanbaatar"],
    MO: ["Macau", 22.2, 113.55, "Asia/Macau"],
    MT: ["Valletta", 35.9, 14.51, "Europe/Malta"],
    MU: ["Port Louis", -20.16, 57.5, "Indian/Mauritius"],
    MX: ["Mexico City", 19.43, -99.13, "America/Mexico_City"],
    MY: ["Kuala Lumpur", 3.14, 101.69, "Asia/Kuala_Lumpur"],
    MZ: ["Maputo", -25.97, 32.57, "Africa/Maputo"],
    NA: ["Windhoek", -22.56, 17.08, "Africa/Windhoek"],
    NG: ["Abuja", 9.08, 7.4, "Africa/Lagos"],
    NI: ["Managua", 12.11, -86.24, "America/Managua"],
    NL: ["Amsterdam", 52.37, 4.9, "Europe/Amsterdam"],
    NO: ["Oslo", 59.91, 10.75, "Europe/Oslo"],
    NP: ["Kathmandu", 27.7, 85.32, "Asia/Kathmandu"],
    NZ: ["Wellington", -41.29, 174.78, "Pacific/Auckland"],
    OM: ["Muscat", 23.61, 58.59, "Asia/Muscat"],
    PA: ["Panama City", 8.98, -79.52, "America/Panama"],
    PE: ["Lima", -12.05, -77.04, "America/Lima"],
    PH: ["Manila", 14.6, 120.98, "Asia/Manila"],
    PK: ["Islamabad", 33.68, 73.05, "Asia/Karachi"],
    PL: ["Warsaw", 52.23, 21.01, "Europe/Warsaw"],
    PR: ["San Juan", 18.47, -66.11, "America/Puerto_Rico"],
    PT: ["Lisbon", 38.72, -9.14, "Europe/Lisbon"],
    PY: ["Asunción", -25.3, -57.64, "America/Asuncion"],
    QA: ["Doha", 25.29, 51.53, "Asia/Qatar"],
    RO: ["Bucharest", 44.43, 26.1, "Europe/Bucharest"],
    RS: ["Belgrade", 44.79, 20.45, "Europe/Belgrade"],
    RU: ["Moscow", 55.76, 37.62, "Europe/Moscow"],
    RW: ["Kigali", -1.94, 30.06, "Africa/Kigali"],
    SA: ["Riyadh", 24.71, 46.68, "Asia/Riyadh"],
    SD: ["Khartoum", 15.5, 32.56, "Africa/Khartoum"],
    SE: ["Stockholm", 59.33, 18.06, "Europe/Stockholm"],
    SG: ["Singapore", 1.35, 103.82, "Asia/Singapore"],
    SI: ["Ljubljana", 46.06, 14.51, "Europe/Ljubljana"],
    SJ: ["Longyearbyen", 78.22, 15.65, "Arctic/Longyearbyen"],
    SK: ["Bratislava", 48.15, 17.11, "Europe/Bratislava"],
    SM: ["San Marino", 43.94, 12.45, "Europe/San_Marino"],
    SN: ["Dakar", 14.72, -17.47, "Africa/Dakar"],
    SR: ["Paramaribo", 5.87, -55.17, "America/Paramaribo"],
    SV: ["San Salvador", 13.69, -89.22, "America/El_Salvador"],
    SY: ["Damascus", 33.51, 36.28, "Asia/Damascus"],
    TH: ["Bangkok", 13.75, 100.5, "Asia/Bangkok"],
    TN: ["Tunis", 36.81, 10.18, "Africa/Tunis"],
    TR: ["Ankara", 39.93, 32.86, "Europe/Istanbul"],
    TW: ["Taipei", 25.03, 121.57, "Asia/Taipei"],
    TZ: ["Dodoma", -6.16, 35.75, "Africa/Dar_es_Salaam"],
    UA: ["Kyiv", 50.45, 30.52, "Europe/Kyiv"],
    UG: ["Kampala", 0.35, 32.58, "Africa/Kampala"],
    US: ["Washington, D.C.", 38.91, -77.04, "America/New_York"],
    UY: ["Montevideo", -34.9, -56.19, "America/Montevideo"],
    UZ: ["Tashkent", 41.3, 69.24, "Asia/Tashkent"],
    VA: ["Vatican City", 41.9, 12.45, "Europe/Vatican"],
    VE: ["Caracas", 10.49, -66.88, "America/Caracas"],
    VN: ["Hanoi", 21.03, 105.85, "Asia/Ho_Chi_Minh"],
    YE: ["Sana'a", 15.37, 44.19, "Asia/Aden"],
    ZA: ["Pretoria", -25.75, 28.19, "Africa/Johannesburg"],
    ZM: ["Lusaka", -15.39, 28.32, "Africa/Lusaka"],
    ZW: ["Harare", -17.83, 31.05, "Africa/Harare"],
  };

  /** Returns just the capital name instantly from local data, or null if not listed. */
  static getCapitalLocal(countryCode) {
    return ApiService.LOCATIONS[countryCode]?.[0] || null;
  }

  /**
   * Returns { capital, lat, lon, timezone } instantly from local data with
   * zero network calls, or null if this country code isn't in the table.
   */
  static getLocationLocal(countryCode) {
    const entry = ApiService.LOCATIONS[countryCode];
    if (!entry) return null;
    const [capital, lat, lon, timezone] = entry;
    return { capital, lat, lon, timezone };
  }

  /**
   * Resolves { capital, lat, lon, timezone } for a destination:
   *  1) instantly from the local LOCATIONS table (no network at all), or
   *  2) if not listed, falls back to the Open-Meteo geocoding API.
   * This is the single entry point Weather/Sun Times/Dashboard should use.
   */
  static async resolveLocation(countryCode, cityName, countryName = "") {
    const local = ApiService.getLocationLocal(countryCode);
    if (local) return local;
    return ApiService.getCoordinates(cityName, countryName);
  }
}
