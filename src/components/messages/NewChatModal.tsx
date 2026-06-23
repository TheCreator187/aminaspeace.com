import { useState, type FormEvent } from "react";
import type { MessageParticipant } from "../../lib/api";
import { ProfileAvatarImage } from "../ProfileAvatarImage";
import { Button, Input } from "../ui";
import { authorLabel } from "./messageUtils";

type Mode = "direct" | "group";

type Props = {
  mode: Mode;
  participants: MessageParticipant[];
  creating: boolean;
  onClose: () => void;
  onCreate: (mode: Mode, memberUsernames: string[], groupName: string) => Promise<void>;
};

export function NewChatModal({ mode, participants, creating, onClose, onCreate }: Props) {
  const [groupName, setGroupName] = useState("");
  const [picked, setPicked] = useState<string[]>([]);

  function togglePick(username: string) {
    if (mode === "direct") {
      setPicked([username]);
      return;
    }
    setPicked((prev) =>
      prev.includes(username) ? prev.filter((u) => u !== username) : [...prev, username],
    );
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (picked.length === 0) return;
    await onCreate(mode, picked, groupName);
    setPicked([]);
    setGroupName("");
  }

  return (
    <div className="messages-modal-backdrop" role="presentation" onClick={onClose}>
      <div
        className="messages-modal"
        role="dialog"
        aria-labelledby="new-chat-title"
        onClick={(e) => e.stopPropagation()}
      >
        <h2 id="new-chat-title" className="text-lg font-semibold text-[var(--color-navy)]">
          {mode === "direct" ? "New direct message" : "New group conference"}
        </h2>
        <p className="mt-1 text-sm text-[var(--color-muted)]">
          {mode === "direct"
            ? "Pick one teammate to message privately."
            : "Name your group and choose who should join."}
        </p>
        <form onSubmit={(e) => void handleSubmit(e)} className="mt-4 space-y-4">
          {mode === "group" && (
            <Input
              label="Group name"
              value={groupName}
              onChange={(e) => setGroupName(e.target.value)}
              placeholder="e.g. Closing team"
              required
            />
          )}
          <div>
            <p className="mb-2 text-sm font-medium text-[var(--color-text)]">
              {mode === "direct" ? "Message" : "Members"}
            </p>
            <ul className="messages-picker-list">
              {participants.map((p) => {
                const label = authorLabel(p);
                const checked = picked.includes(p.username);
                return (
                  <li key={p.username}>
                    <label className={`messages-picker-item ${checked ? "messages-picker-item-on" : ""}`}>
                      <input
                        type={mode === "direct" ? "radio" : "checkbox"}
                        name="participant"
                        checked={checked}
                        onChange={() => togglePick(p.username)}
                        className="sr-only"
                      />
                      <ProfileAvatarImage
                        profile={p}
                        label={label}
                        sizeClass="h-9 w-9 rounded-lg object-cover ring-1 ring-[var(--color-line)] text-xs shrink-0"
                      />
                      <span className="min-w-0 flex-1">
                        <span className="block font-semibold text-[var(--color-navy)]">{label}</span>
                        <span className="block text-xs text-[var(--color-muted)]">
                          @{p.username}
                          {p.role === "admin" ? " · Admin" : ""}
                        </span>
                      </span>
                    </label>
                  </li>
                );
              })}
            </ul>
          </div>
          <div className="flex gap-2 justify-end">
            <Button type="button" variant="ghost" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" disabled={creating || picked.length === 0}>
              {creating ? "Starting…" : mode === "direct" ? "Open chat" : "Create group"}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
