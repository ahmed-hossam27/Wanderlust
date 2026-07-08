import { BaseView } from "./BaseView.js";
import { ApiService } from "../services/ApiService.js";

/* =====================================================
   CurrencyView
   ===================================================== */

export const POPULAR = [
  { code: "EUR", name: "Euro", flag: "eu" },
  { code: "GBP", name: "British Pound", flag: "gb" },
  { code: "EGP", name: "Egyptian Pound", flag: "eg" },
  { code: "AED", name: "UAE Dirham", flag: "ae" },
  { code: "SAR", name: "Saudi Riyal", flag: "sa" },
  { code: "JPY", name: "Japanese Yen", flag: "jp" },
  { code: "CAD", name: "Canadian Dollar", flag: "ca" },
  { code: "INR", name: "Indian Rupee", flag: "in" },
];

export class CurrencyView extends BaseView {
  constructor(state) {
    super("currency-view", state);
    this.amountInput = document.getElementById("currency-amount");
    this.fromSelect = document.getElementById("currency-from");
    this.toSelect = document.getElementById("currency-to");
    this.swapBtn = document.getElementById("swap-currencies-btn");
    this.convertBtn = document.getElementById("convert-btn");
    this.resultBox = document.getElementById("currency-result");
    this.popularGrid = document.getElementById("popular-currencies");

    this.usdRates = null; // cache: 1 USD -> every currency
    this._bindEvents();
  }

  _bindEvents() {
    this.convertBtn.addEventListener("click", () => this._convert());
    this.swapBtn.addEventListener("click", () => {
      const tmp = this.fromSelect.value;
      this.fromSelect.value = this.toSelect.value;
      this.toSelect.value = tmp;
      this._convert();
    });
  }

  async load() {
    if (!this.usdRates) {
      try {
        this.usdRates = await ApiService.getExchangeRates("USD");
        this._populateSelects();
        this._renderPopular();
      } catch (err) {
        console.error(err);
        UIService.toast("Couldn't load live exchange rates.", "error");
        return;
      }
    }
    this._convert();
  }

  _populateSelects() {
    const codes = Object.keys(this.usdRates).sort();
    const options = codes
      .map((c) => `<option value="${c}">${c}</option>`)
      .join("");

    this.fromSelect.innerHTML = options;
    this.toSelect.innerHTML = options;
    this.fromSelect.value = "USD";
    this.toSelect.value = codes.includes("EGP") ? "EGP" : codes[0];
  }

  _renderPopular() {
    this.popularGrid.innerHTML = POPULAR.filter((c) => this.usdRates[c.code])
      .map(
        (c) => `
        <div class="popular-currency-card" data-code="${c.code}">
          <img src="https://flagcdn.com/w40/${c.flag}.png" alt="${c.code}" class="flag">
          <div class="info"><div class="code">${c.code}</div><div class="name">${c.name}</div></div>
          <div class="rate">${this.usdRates[c.code].toFixed(4)}</div>
        </div>`,
      )
      .join("");

    this.popularGrid
      .querySelectorAll(".popular-currency-card")
      .forEach((card) =>
        card.addEventListener("click", () => {
          this.toSelect.value = card.dataset.code;
          this._convert();
        }),
      );
  }

  _convert() {
    const amount = parseFloat(this.amountInput.value) || 0;
    const from = this.fromSelect.value;
    const to = this.toSelect.value;

    if (!this.usdRates[from] || !this.usdRates[to]) return;

    const crossRate = this.usdRates[to] / this.usdRates[from];
    const converted = amount * crossRate;

    this.resultBox.innerHTML = `
      <div class="conversion-display">
        <div class="conversion-from">
          <span class="amount">${amount.toLocaleString(undefined, { maximumFractionDigits: 2 })}</span>
          <span class="currency-code">${from}</span>
        </div>
        <div class="conversion-equals"><i class="fa-solid fa-equals"></i></div>
        <div class="conversion-to">
          <span class="amount">${converted.toLocaleString(undefined, { maximumFractionDigits: 2 })}</span>
          <span class="currency-code">${to}</span>
        </div>
      </div>
      <div class="exchange-rate-info">
        <p>1 ${from} = ${crossRate.toFixed(4)} ${to}</p>
        <small>Last updated: ${new Date().toLocaleString("en-US", { dateStyle: "long" })}</small>
      </div>`;
  }
}

