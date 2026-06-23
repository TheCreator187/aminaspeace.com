import { useCallback, useEffect, useMemo, useState } from "react";
import {
  createCalendarEvent,
  deleteCalendarEvent,
  fetchCalendarEvents,
  fetchCalendarParticipants,
  updateCalendarEvent,
  type CalendarEvent,
  type CalendarParticipant,
} from "../lib/api";
import { useAuth } from "../lib/auth";
import {
  WEEKDAYS,
  addMonths,
  eventOnDay,
  formatEventTime,
  formatMonthYear,
  monthGridCells,
  rangeIso,
  sameDay,
} from "../lib/calendarUtils";
import { CalendarEventModal } from "../components/calendar/CalendarEventModal";
import { SectionTitle } from "../components/ui";

export function CalendarPage() {
  const { user, isAdmin } = useAuth();
  const [viewMonth, setViewMonth] = useState(() => new Date());
  const [events, setEvents] = useState<CalendarEvent[]>([]);
  const [participants, setParticipants] = useState<CalendarParticipant[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<CalendarEvent | null>(null);
  const [pickDay, setPickDay] = useState<Date | null>(null);
  const [selectedDay, setSelectedDay] = useState<Date | null>(null);

  const today = useMemo(() => new Date(), []);
  const grid = useMemo(() => monthGridCells(viewMonth), [viewMonth]);

  const loadEvents = useCallback(async () => {
    const { start, end } = rangeIso(viewMonth);
    const data = await fetchCalendarEvents(start, end);
    setEvents(data.events);
  }, [viewMonth]);

  useEffect(() => {
    setLoading(true);
    setError("");
    Promise.all([loadEvents(), fetchCalendarParticipants().then(setParticipants)])
      .catch((e) => setError(e instanceof Error ? e.message : "Could not load calendar"))
      .finally(() => setLoading(false));
  }, [loadEvents]);

  const dayEvents = useMemo(() => {
    const day = selectedDay ?? today;
    return events
      .filter((ev) => eventOnDay(ev, day))
      .sort((a, b) => new Date(a.starts_at).getTime() - new Date(b.starts_at).getTime());
  }, [events, selectedDay, today]);

  function openNew(day: Date) {
    setEditing(null);
    setPickDay(day);
    setModalOpen(true);
  }

  function openEdit(ev: CalendarEvent) {
    setEditing(ev);
    setPickDay(null);
    setModalOpen(true);
  }

  function closeModal() {
    setModalOpen(false);
    setEditing(null);
    setPickDay(null);
  }

  const canModify = (ev: CalendarEvent) => ev.created_by === user || isAdmin;

  async function handleSave(payload: Parameters<typeof createCalendarEvent>[0]) {
    setSaving(true);
    setError("");
    try {
      if (editing) {
        await updateCalendarEvent(editing.id, payload);
      } else {
        await createCalendarEvent(payload);
      }
      closeModal();
      await loadEvents();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not save event");
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete() {
    if (!editing) return;
    setSaving(true);
    try {
      await deleteCalendarEvent(editing.id);
      closeModal();
      await loadEvents();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not delete event");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="calendar-page">
      <SectionTitle kicker="Team" title="Team calendar">
        Shared meetings, follow-ups, and deadlines for the whole workspace.
      </SectionTitle>

      <div className="calendar-toolbar">
        <div className="calendar-toolbar-nav">
          <button type="button" className="calendar-btn calendar-btn-ghost" onClick={() => setViewMonth((m) => addMonths(m, -1))}>
            ←
          </button>
          <button type="button" className="calendar-btn calendar-btn-ghost" onClick={() => setViewMonth(new Date())}>
            Today
          </button>
          <button type="button" className="calendar-btn calendar-btn-ghost" onClick={() => setViewMonth((m) => addMonths(m, 1))}>
            →
          </button>
        </div>
        <h2 className="calendar-month-label">{formatMonthYear(viewMonth)}</h2>
        <button type="button" className="calendar-btn calendar-btn-primary" onClick={() => openNew(selectedDay ?? today)}>
          + New event
        </button>
      </div>

      {error && <p className="calendar-error" role="alert">{error}</p>}
      {loading && <p className="calendar-loading">Loading calendar…</p>}

      <div className="calendar-layout">
        <div className="calendar-grid-wrap">
          <div className="calendar-weekdays">
            {WEEKDAYS.map((d) => (
              <span key={d} className="calendar-weekday">
                {d}
              </span>
            ))}
          </div>
          <div className="calendar-grid" aria-label="Month view">
            {grid.map(({ date, inMonth }) => {
              const isToday = sameDay(date, today);
              const isSelected = selectedDay ? sameDay(date, selectedDay) : false;
              const cellEvents = events.filter((ev) => eventOnDay(ev, date)).slice(0, 3);
              const more = events.filter((ev) => eventOnDay(ev, date)).length - cellEvents.length;
              return (
                <button
                  key={date.toISOString()}
                  type="button"
                  className={[
                    "calendar-cell",
                    !inMonth ? "calendar-cell--faded" : "",
                    isToday ? "calendar-cell--today" : "",
                    isSelected ? "calendar-cell--selected" : "",
                  ]
                    .filter(Boolean)
                    .join(" ")}
                  onClick={() => setSelectedDay(date)}
                  onDoubleClick={() => openNew(date)}
                >
                  <span className="calendar-cell-num">{date.getDate()}</span>
                  <div className="calendar-cell-events">
                    {cellEvents.map((ev) => (
                      <span
                        key={ev.id}
                        className={`calendar-chip calendar-chip--${ev.color || "blue"}`}
                        onClick={(e) => {
                          e.stopPropagation();
                          openEdit(ev);
                        }}
                        onKeyDown={(e) => e.key === "Enter" && (e.stopPropagation(), openEdit(ev))}
                        role="button"
                        tabIndex={0}
                      >
                        {ev.title}
                      </span>
                    ))}
                    {more > 0 && <span className="calendar-cell-more">+{more} more</span>}
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        <aside className="calendar-sidebar">
          <h3 className="calendar-sidebar-title">
            {selectedDay
              ? selectedDay.toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" })
              : "Select a day"}
          </h3>
          {selectedDay && (
            <button type="button" className="calendar-btn calendar-btn-ghost calendar-sidebar-add" onClick={() => openNew(selectedDay)}>
              Add event this day
            </button>
          )}
          <ul className="calendar-day-list">
            {dayEvents.length === 0 && (
              <li className="calendar-day-empty">No events{selectedDay ? " on this day" : ""}.</li>
            )}
            {dayEvents.map((ev) => (
              <li key={ev.id}>
                <button
                  type="button"
                  className={`calendar-day-item calendar-day-item--${ev.color || "blue"}`}
                  onClick={() => openEdit(ev)}
                >
                  <span className="calendar-day-item-title">{ev.title}</span>
                  <span className="calendar-day-item-time">{formatEventTime(ev)}</span>
                  {ev.location && <span className="calendar-day-item-loc">{ev.location}</span>}
                  <span className="calendar-day-item-by">{ev.created_by}</span>
                </button>
              </li>
            ))}
          </ul>
        </aside>
      </div>

      <CalendarEventModal
        open={modalOpen}
        event={editing}
        initialDay={pickDay}
        participants={participants}
        saving={saving}
        onClose={closeModal}
        onSave={handleSave}
        onDelete={editing && canModify(editing) ? handleDelete : undefined}
      />
    </div>
  );
}
