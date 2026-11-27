export type NoteReminderStatus = "overdue" | "today" | "upcoming" | "undated" | "done";

export type NoteLike = {
  id: string;
  title: string;
  content: string | null;
  reminder_date: string | null;
  is_done: boolean;
  created_at: string;
};

/** Classifies a note relative to `todayIso` (`YYYY-MM-DD`). */
export function noteReminderStatus(
  reminderDate: string | null | undefined,
  isDone: boolean,
  todayIso: string,
): NoteReminderStatus {
  if (isDone) return "done";
  if (!reminderDate) return "undated";
  if (reminderDate < todayIso) return "overdue";
  if (reminderDate === todayIso) return "today";
  return "upcoming";
}

/** Formats an ISO date (`YYYY-MM-DD`) with Arabic weekday name and full date. */
export function formatArabicDayAndDate(isoDate: string | null | undefined): string {
  if (!isoDate) return "بدون تاريخ";
  const parts = isoDate.split("-").map(Number);
  if (parts.length !== 3 || parts.some((n) => !Number.isFinite(n))) return isoDate;
  const d = new Date(parts[0]!, parts[1]! - 1, parts[2]!);
  try {
    return new Intl.DateTimeFormat("ar-EG", {
      weekday: "long",
      year: "numeric",
      month: "long",
      day: "numeric",
    }).format(d);
  } catch {
    return isoDate;
  }
}

/** Adds `days` to a `YYYY-MM-DD` date string without timezone drift. */
export function addDaysISO(baseIso: string, days: number): string {
  const [y, m, d] = baseIso.split("-").map(Number);
  const dt = new Date(Date.UTC(y!, m! - 1, d! + days));
  return dt.toISOString().slice(0, 10);
}

const STATUS_RANK: Record<NoteReminderStatus, number> = {
  overdue: 0,
  today: 1,
  upcoming: 2,
  undated: 3,
  done: 4,
};

/** Orders open notes by urgency (overdue → today → upcoming → undated), then completed notes. */
export function sortNotes<T extends NoteLike>(notes: T[], todayIso: string): T[] {
  return [...notes].sort((a, b) => {
    const sa = noteReminderStatus(a.reminder_date, a.is_done, todayIso);
    const sb = noteReminderStatus(b.reminder_date, b.is_done, todayIso);
    if (STATUS_RANK[sa] !== STATUS_RANK[sb]) return STATUS_RANK[sa] - STATUS_RANK[sb];
    if (a.reminder_date && b.reminder_date && a.reminder_date !== b.reminder_date) {
      return a.reminder_date.localeCompare(b.reminder_date);
    }
    return b.created_at.localeCompare(a.created_at);
  });
}