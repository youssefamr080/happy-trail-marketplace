import { describe, expect, it } from "vitest";
import { addDaysISO, formatArabicDayAndDate, noteReminderStatus, sortNotes } from "@/lib/notes";

describe("notes reminder helpers", () => {
  const today = "2026-11-27";

  it("classifies overdue, today, upcoming, undated, and done notes", () => {
    expect(noteReminderStatus("2026-11-26", false, today)).toBe("overdue");
    expect(noteReminderStatus("2026-11-27", false, today)).toBe("today");
    expect(noteReminderStatus("2026-11-30", false, today)).toBe("upcoming");
    expect(noteReminderStatus(null, false, today)).toBe("undated");
    expect(noteReminderStatus("2026-11-26", true, today)).toBe("done");
  });

  it("formats Arabic weekday and date for dated notes and labels undated notes", () => {
    expect(formatArabicDayAndDate(null)).toBe("بدون تاريخ");
    const formatted = formatArabicDayAndDate("2026-11-27");
    expect(formatted).toContain("الجمعة");
  });

  it("computes next day ISO cleanly", () => {
    expect(addDaysISO("2026-11-30", 1)).toBe("2026-12-01");
  });

  it("sorts overdue first, then today, upcoming, undated, and completed last", () => {
    const sorted = sortNotes(
      [
        { id: "done", title: "d", content: null, reminder_date: "2026-11-25", is_done: true, created_at: "2026-11-20" },
        { id: "free", title: "f", content: null, reminder_date: null, is_done: false, created_at: "2026-11-27" },
        { id: "next", title: "u", content: null, reminder_date: "2026-12-02", is_done: false, created_at: "2026-11-26" },
        { id: "now", title: "t", content: null, reminder_date: "2026-11-27", is_done: false, created_at: "2026-11-25" },
        { id: "late", title: "o", content: null, reminder_date: "2026-11-24", is_done: false, created_at: "2026-11-24" },
      ],
      today,
    );
    expect(sorted.map((n) => n.id)).toEqual(["late", "now", "next", "free", "done"]);
  });
});