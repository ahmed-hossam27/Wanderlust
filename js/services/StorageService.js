/* =====================================================
   StorageService
   Wraps localStorage so "My Plans" survives page reloads.
   No backend / endpoint is used here on purpose (per spec).
   ===================================================== */

export class StorageService {
  static KEY = "Uvng3tUjxu5Qk0Maw3lJygoIgEs2CZnj";

  /** Return every saved plan as an array of plain objects. */
  static getAll() {
    try {
      const raw = localStorage.getItem(StorageService.KEY);
      return raw ? JSON.parse(raw) : [];
    } catch (err) {
      console.error("StorageService.getAll failed:", err);
      return [];
    }
  }

  /** Persist the full plans array back to localStorage. */
  static setAll(plans) {
    localStorage.setItem(StorageService.KEY, JSON.stringify(plans));
  }

  /** Does a plan with this id already exist? */
  static exists(id) {
    return StorageService.getAll().some((p) => p.id === id);
  }

  /** Save a new plan (no-op if it already exists). Returns true if it was added. */
  static save(plan) {
    const plans = StorageService.getAll();
    if (plans.some((p) => p.id === plan.id)) return false;
    plans.unshift(plan);
    StorageService.setAll(plans);
    return true;
  }

  /** Remove a plan by id. Returns true if something was removed. */
  static remove(id) {
    const plans = StorageService.getAll();
    const next = plans.filter((p) => p.id !== id);
    const changed = next.length !== plans.length;
    if (changed) StorageService.setAll(next);
    return changed;
  }

  /** Remove every saved plan. */
  static clearAll() {
    StorageService.setAll([]);
  }

  /** Plans filtered by type: "holiday" | "event" | "longweekend" | "all" */
  static getByType(type) {
    const plans = StorageService.getAll();
    if (!type || type === "all") return plans;
    return plans.filter((p) => p.type === type);
  }

  /** Small helper used across views to know if a card is already saved. */
  static isSaved(id) {
    return StorageService.exists(id);
  }
}

