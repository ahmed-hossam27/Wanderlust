import { AppState } from "./state/AppState.js";
import { Router } from "./router/Router.js";
import { UIService } from "./services/UIService.js";
import { StorageService } from "./services/StorageService.js";
import { DashboardView } from "./views/DashboardView.js";
import { HolidaysView } from "./views/HolidaysView.js";
import { EventsView } from "./views/EventsView.js";
import { WeatherView } from "./views/WeatherView.js";
import { LongWeekendsView } from "./views/LongWeekendsView.js";
import { CurrencyView } from "./views/CurrencyView.js";
import { SunTimesView } from "./views/SunTimesView.js";
import { MyPlansView } from "./views/MyPlansView.js";

/* =====================================================
   Wanderlust - main.js
   The App class is the composition root: it creates the
   shared state, the router, every view, and wires up the
   sidebar / header chrome that isn't owned by any one view.
   ===================================================== */

const PAGE_META = {
  dashboard: {
    title: "Dashboard",
    subtitle: "Welcome back! Ready to plan your next adventure?",
  },
  holidays: {
    title: "Holidays",
    subtitle: "Browse public holidays and plan your trips around them",
  },
  events: {
    title: "Events",
    subtitle: "Discover concerts, sports, theatre and more",
  },
  weather: { title: "Weather", subtitle: "Check 7-day weather forecasts" },
  "long-weekends": {
    title: "Long Weekends",
    subtitle: "Find holidays near weekends - perfect for mini-trips",
  },
  currency: {
    title: "Currency Converter",
    subtitle: "Convert between currencies with live exchange rates",
  },
  "sun-times": {
    title: "Sun Times",
    subtitle: "Plan your activities around golden hour",
  },
  "my-plans": {
    title: "My Plans",
    subtitle: "Your saved holidays, events, and trip ideas",
  },
};

export class App {
  constructor() {
    this.state = AppState.getInstance();
    this.router = new Router((view) => this.switchView(view));

    this.sidebar = document.getElementById("sidebar");
    this.sidebarOverlay = document.getElementById("sidebar-overlay");
    this.mobileMenuBtn = document.getElementById("mobile-menu-btn");
    this.pageTitle = document.getElementById("page-title");
    this.pageSubtitle = document.getElementById("page-subtitle");
    this.navItems = [...document.querySelectorAll(".nav-item[data-view]")];

    // one instance per view, created once and reused for the whole session
    this.views = {
      dashboard: new DashboardView(this.state, () =>
        this._refreshDependentViews(),
      ),
      holidays: new HolidaysView(this.state),
      events: new EventsView(this.state),
      weather: new WeatherView(this.state),
      "long-weekends": new LongWeekendsView(this.state),
      currency: new CurrencyView(this.state),
      "sun-times": new SunTimesView(this.state),
      "my-plans": new MyPlansView(this.state),
    };

    this.currentView = "dashboard";
  }

  async init() {
    UIService.init();
    this._bindSidebar();
    this._bindMobileMenu();
    this._startClock();

    await this.views.dashboard.populateCountries();

    this.router.init();
  }

  _bindSidebar() {
    this.navItems.forEach((item) => {
      item.addEventListener("click", (e) => {
        e.preventDefault();
        this.router.navigate(item.dataset.view);
        this._closeMobileSidebar();
      });
    });
  }

  _bindMobileMenu() {
    this.mobileMenuBtn.addEventListener("click", () => {
      this.sidebar.classList.add("open");
      this.sidebarOverlay.classList.remove("hidden");
      this.sidebarOverlay.classList.add("active");
    });
    this.sidebarOverlay.addEventListener("click", () =>
      this._closeMobileSidebar(),
    );
  }

  _closeMobileSidebar() {
    this.sidebar.classList.remove("open");
    this.sidebarOverlay.classList.remove("active");
    setTimeout(() => this.sidebarOverlay.classList.add("hidden"), 250);
  }

  _startClock() {
    const el = document.getElementById("current-datetime");
    const tick = () => {
      el.textContent = new Date().toLocaleString("en-US", {
        weekday: "short",
        month: "short",
        day: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      });
    };
    tick();
    setInterval(tick, 30000);
  }

  /** Switch the active <section class="view">, update header + nav highlighting, then load the view's data. */
  async switchView(viewName) {
    if (!this.views[viewName]) viewName = "dashboard";
    this.currentView = viewName;

    document
      .querySelectorAll(".view")
      .forEach((el) => el.classList.remove("active"));
    document.getElementById(`${viewName}-view`).classList.add("active");

    this.navItems.forEach((item) =>
      item.classList.toggle("active", item.dataset.view === viewName),
    );

    const meta = PAGE_META[viewName];
    this.pageTitle.textContent = meta.title;
    this.pageSubtitle.textContent = meta.subtitle;

    try {
      await this.views[viewName].activate();
    } catch (err) {
      console.error(`Failed to load view "${viewName}":`, err);
      UIService.toast("Something went wrong loading this page.", "error");
    }
  }

  /** Called after the Dashboard search changes the global selection. */
  _refreshDependentViews() {
    // Any already-visited view should refetch next time it's opened
    // with the new country/city - the per-country cache in AppState
    // already takes care of that automatically because its key changes.
  }
}
