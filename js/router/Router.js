/* =====================================================
   Router (Bonus feature)
   Keeps the browser URL in sync with the active view:
     dashboard      -> /
     holidays       -> /holidays
     events         -> /events
     weather        -> /weather
     long-weekends  -> /long-weekends
     currency       -> /currency
     sun-times      -> /sun-times
     my-plans       -> /plans

   Uses history.pushState so the address bar updates without a
   full page reload, and listens to "popstate" so the browser's
   back/forward buttons work correctly.

   Note: because this is a static front-end app with no server,
   refreshing the page on a deep link (e.g. /weather) will only
   work if your local server is configured to always serve
   index.html (a "history API fallback"). Navigating through the
   app itself always works.
   ===================================================== */

export class Router {
  /** @param {(viewName: string) => void} onNavigate */
  constructor(onNavigate) {
    this.onNavigate = onNavigate;

    this.routes = {
      dashboard: "/",
      holidays: "/holidays",
      events: "/events",
      weather: "/weather",
      "long-weekends": "/long-weekends",
      currency: "/currency",
      "sun-times": "/sun-times",
      "my-plans": "/plans",
    };

    this.pathToView = Object.fromEntries(
      Object.entries(this.routes).map(([view, path]) => [path, view]),
    );

    window.addEventListener("popstate", () => {
      this.onNavigate(this._resolveView(location.pathname), false);
    });
  }

  _resolveView(pathname) {
    return this.pathToView[pathname] || "dashboard";
  }

  /** Read the current URL and trigger the matching view once, on first load. */
  init() {
    const view = this._resolveView(location.pathname);
    this.onNavigate(view, false);
    return view;
  }

  /** Navigate to a view, pushing a new history entry (unless pushHistory=false). */
  navigate(viewName, pushHistory = true) {
    const path = this.routes[viewName] || "/";
    if (pushHistory && location.pathname !== path) {
      history.pushState({ view: viewName }, "", path);
    }
    this.onNavigate(viewName, false);
  }
}
