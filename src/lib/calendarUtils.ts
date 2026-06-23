const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"] as const;

export { WEEKDAYS };

export function startOfMonth(d: Date): Date {
  return new Date(d.getFullYear(), d.getMonth(), 1);
}

export function endOfMonth(d: Date): Date {
  return new Date(d.getFullYear(), d.getMonth() + 1, 0, 23, 59, 59, 999);
}

export function addMonths(d: Date, n: number): Date {
  return new Date(d.getFullYear(), d.getMonth() + n, 1);
}

/** Monday-based week grid cells including leading/trailing days. */
export function monthGridCells(view: Date): { date: Date; inMonth: boolean }[] {
  const first = startOfMonth(view);
  const startPad = first.getDay();
  const gridStart = new Date(first);
  gridStart.setDate(first.getDate() - startPad);
  const cells: { date: Date; inMonth: boolean }[] = [];
  for (let i = 0; i < 42; i++) {
    const date = new Date(gridStart);
    date.setDate(gridStart.getDate() + i);
    cells.push({ date, inMonth: date.getMonth() === view.getMonth() });
  }
  return cells;
}

export function sameDay(a: Date, b: Date): boolean {
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  );
}

export function eventOnDay(ev: { starts_at: string; ends_at: string; all_day: boolean }, day: Date): boolean {
  const start = new Date(ev.starts_at);
  const end = new Date(ev.ends_at);
  const dayStart = new Date(day.getFullYear(), day.getMonth(), day.getDate());
  const dayEnd = new Date(day.getFullYear(), day.getMonth(), day.getDate(), 23, 59, 59, 999);
  return start <= dayEnd && end >= dayStart;
}

export function rangeIso(view: Date): { start: string; end: string } {
  const start = startOfMonth(view);
  start.setDate(start.getDate() - 7);
  const end = endOfMonth(view);
  end.setDate(end.getDate() + 14);
  return { start: start.toISOString(), end: end.toISOString() };
}

export function toDatetimeLocalValue(iso: string, allDay: boolean): string {
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, "0");
  if (allDay) {
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T09:00`;
  }
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function fromDatetimeLocalValue(value: string, allDay: boolean, end = false): string {
  const d = new Date(value);
  if (allDay) {
    if (end) {
      d.setHours(23, 59, 59, 0);
    } else {
      d.setHours(0, 0, 0, 0);
    }
  }
  return d.toISOString();
}

export function defaultRangeForDay(day: Date): { starts_at: string; ends_at: string } {
  const start = new Date(day.getFullYear(), day.getMonth(), day.getDate(), 9, 0, 0, 0);
  const end = new Date(day.getFullYear(), day.getMonth(), day.getDate(), 10, 0, 0, 0);
  return { starts_at: start.toISOString(), ends_at: end.toISOString() };
}

export function formatMonthYear(d: Date): string {
  return d.toLocaleString(undefined, { month: "long", year: "numeric" });
}

export function formatEventTime(ev: { starts_at: string; ends_at: string; all_day: boolean }): string {
  if (ev.all_day) return "All day";
  const s = new Date(ev.starts_at);
  const e = new Date(ev.ends_at);
  const opts: Intl.DateTimeFormatOptions = { hour: "numeric", minute: "2-digit" };
  if (sameDay(s, e)) {
    return `${s.toLocaleTimeString(undefined, opts)} – ${e.toLocaleTimeString(undefined, opts)}`;
  }
  return `${s.toLocaleString(undefined, { month: "short", day: "numeric", ...opts })} – ${e.toLocaleString(undefined, { month: "short", day: "numeric", ...opts })}`;
}
