/* Wanderlust - entry point. Loaded as <script type="module" src="js/main.js"> */
import { App } from "./App.js";

document.addEventListener("DOMContentLoaded", () => {
  const app = new App();
  app.init();
});
