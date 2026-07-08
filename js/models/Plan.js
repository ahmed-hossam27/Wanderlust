/* =====================================================
   Plan
   Small model class describing one saved item in "My Plans".
   Having a real class (instead of a raw object literal)
   is part of the OOP structure of the app.
   ===================================================== */

export class Plan {
  /**
   * @param {"holiday"|"event"|"longweekend"} type
   * @param {string} id           unique id, stable across re-renders
   * @param {string} title
   * @param {string} dateLabel    human readable date / date range
   * @param {string} subLabel     secondary line (country, venue, dayCount...)
   * @param {string} icon         font-awesome class for the details line
   */
  constructor(type, id, title, dateLabel, subLabel, icon) {
    this.type = type;
    this.id = id;
    this.title = title;
    this.dateLabel = dateLabel;
    this.subLabel = subLabel;
    this.icon = icon;
    this.savedAt = new Date().toISOString();
  }

  static fromHoliday(holiday, countryName) {
    const id = `holiday-${holiday.countryCode}-${holiday.date}-${holiday.name}`;
    return new Plan(
      "holiday",
      id,
      holiday.localName || holiday.name,
      new Date(holiday.date).toLocaleDateString("en-US", {
        weekday: "long",
        month: "short",
        day: "numeric",
        year: "numeric",
      }),
      countryName,
      "fa-solid fa-calendar-check",
    );
  }

  static fromEvent(event) {
    const id = `event-${event.id}`;
    const dateLabel = event.date
      ? new Date(
          `${event.date}T${event.time || "00:00:00"}`,
        ).toLocaleDateString("en-US", {
          month: "short",
          day: "numeric",
          year: "numeric",
        })
      : "Date TBA";
    return new Plan(
      "event",
      id,
      event.name,
      dateLabel,
      event.venue,
      "fa-solid fa-ticket",
    );
  }

  static fromLongWeekend(lw, countryName, index) {
    const id = `lw-${lw.startDate}-${lw.endDate}`;
    const start = new Date(lw.startDate).toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
    });
    const end = new Date(lw.endDate).toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
      year: "numeric",
    });
    return new Plan(
      "longweekend",
      id,
      `Long Weekend #${index + 1} (${lw.dayCount} days)`,
      `${start} - ${end}`,
      countryName,
      "fa-solid fa-umbrella-beach",
    );
  }
}
