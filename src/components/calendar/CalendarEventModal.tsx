import { useEffect, useState, type FormEvent } from "react";
import type { CalendarEvent, CalendarEventColor, CalendarParticipant } from "../../lib/api";
import {
  defaultRangeForDay,
  fromDatetimeLocalValue,
  toDatetimeLocalValue,
} from "../../lib/calendarUtils";

const COLORS: CalendarEventColor[] = ["blue", "green", "amber", "rose", "violet", "slate"];

type Props = {
  open: boolean;
  event: CalendarEvent | null;
  initialDay: Date | null;
  participants: CalendarParticipant[];
  saving: boolean;
  onClose: () => void;
  onSave: (payload: {
    title: string;
    description: string | null;
    location: string | null;
    starts_at: string;
    ends_at: string;
    all_day: boolean;
    color: CalendarEventColor;
    attendee_usernames: string[];
  }) => Promise<void>;
  onDelete?: () => Promise<void>;
};

export function CalendarEventModal({
  open,
  event,
  initialDay,
  participants,
  saving,
  onClose,
  onSave,
  onDelete,
}: Props) {
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [location, setLocation] = useState("");
  const [startsLocal, setStartsLocal] = useState("");
  const [endsLocal, setEndsLocal] = useState("");
  const [allDay, setAllDay] = useState(false);
  const [color, setColor] = useState<CalendarEventColor>("blue");
  const [attendees, setAttendees] = useState<string[]>([]);

  useEffect(() => {
    if (!open) return;
    if (event) {
      setTitle(event.title);
      setDescription(event.description ?? "");
      setLocation(event.location ?? "");
      setAllDay(event.all_day);
      setColor((event.color as CalendarEventColor) || "blue");
      setStartsLocal(toDatetimeLocalValue(event.starts_at, event.all_day));
      setEndsLocal(toDatetimeLocalValue(event.ends_at, event.all_day));
      setAttendees(event.attendee_usernames ?? []);
    } else if (initialDay) {
      const { starts_at, ends_at } = defaultRangeForDay(initialDay);
      setTitle("");
      setDescription("");
      setLocation("");
      setAllDay(false);
      setColor("blue");
      setStartsLocal(toDatetimeLocalValue(starts_at, false));
      setEndsLocal(toDatetimeLocalValue(ends_at, false));
      setAttendees([]);
    }
  }, [open, event, initialDay]);

  if (!open) return null;

  const canDelete = Boolean(event && onDelete);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    const t = title.trim();
    if (!t) return;
    await onSave({
      title: t,
      description: description.trim() || null,
      location: location.trim() || null,
      starts_at: fromDatetimeLocalValue(startsLocal, allDay, false),
      ends_at: fromDatetimeLocalValue(endsLocal, allDay, true),
      all_day: allDay,
      color,
      attendee_usernames: attendees,
    });
  }

  function toggleAttendee(username: string) {
    setAttendees((prev) =>
      prev.includes(username) ? prev.filter((u) => u !== username) : [...prev, username],
    );
  }

  return (
    <div className="calendar-modal-backdrop" role="presentation" onClick={onClose}>
      <div
        className="calendar-modal"
        role="dialog"
        aria-labelledby="calendar-event-title"
        onClick={(e) => e.stopPropagation()}
      >
        <header className="calendar-modal-head">
          <h2 id="calendar-event-title">{event ? "Edit event" : "New team event"}</h2>
          <button type="button" className="calendar-modal-close" onClick={onClose} aria-label="Close">
            ×
          </button>
        </header>
        <form className="calendar-modal-form" onSubmit={(e) => void handleSubmit(e)}>
          <label className="calendar-field">
            <span>Title</span>
            <input value={title} onChange={(e) => setTitle(e.target.value)} required maxLength={256} autoFocus />
          </label>
          <label className="calendar-field">
            <span>When — start</span>
            <input
              type="datetime-local"
              value={startsLocal}
              onChange={(e) => setStartsLocal(e.target.value)}
              required
            />
          </label>
          <label className="calendar-field">
            <span>When — end</span>
            <input
              type="datetime-local"
              value={endsLocal}
              onChange={(e) => setEndsLocal(e.target.value)}
              required
            />
          </label>
          <label className="calendar-check">
            <input type="checkbox" checked={allDay} onChange={(e) => setAllDay(e.target.checked)} />
            All day
          </label>
          <label className="calendar-field">
            <span>Location</span>
            <input value={location} onChange={(e) => setLocation(e.target.value)} maxLength={512} placeholder="Optional" />
          </label>
          <label className="calendar-field">
            <span>Notes</span>
            <textarea value={description} onChange={(e) => setDescription(e.target.value)} rows={3} placeholder="Optional" />
          </label>
          <div className="calendar-field">
            <span>Color</span>
            <div className="calendar-color-pick">
              {COLORS.map((c) => (
                <button
                  key={c}
                  type="button"
                  className={`calendar-color-swatch calendar-color-swatch--${c} ${color === c ? "is-selected" : ""}`}
                  aria-label={c}
                  aria-pressed={color === c}
                  onClick={() => setColor(c)}
                />
              ))}
            </div>
          </div>
          {participants.length > 0 && (
            <fieldset className="calendar-attendees">
              <legend>Invite teammates</legend>
              <div className="calendar-attendee-list">
                {participants.map((p) => (
                  <label key={p.username} className="calendar-attendee-item">
                    <input
                      type="checkbox"
                      checked={attendees.includes(p.username)}
                      onChange={() => toggleAttendee(p.username)}
                    />
                    <span>{p.display_name || p.nickname || p.username}</span>
                  </label>
                ))}
              </div>
            </fieldset>
          )}
          {event && (
            <p className="calendar-meta">
              Created by <strong>{event.created_by}</strong>
            </p>
          )}
          <div className="calendar-modal-actions">
            {canDelete && onDelete && (
              <button type="button" className="calendar-btn calendar-btn-danger" disabled={saving} onClick={() => void onDelete()}>
                Delete
              </button>
            )}
            <span className="calendar-modal-actions-spacer" />
            <button type="button" className="calendar-btn calendar-btn-ghost" onClick={onClose}>
              Cancel
            </button>
            <button type="submit" className="calendar-btn calendar-btn-primary" disabled={saving}>
              {saving ? "Saving…" : event ? "Save" : "Create"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
