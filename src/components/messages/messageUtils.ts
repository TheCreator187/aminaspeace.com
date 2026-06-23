import type { TeamMessageItem } from "../../lib/api";
import { profileDisplayName } from "../../lib/greeting";

export function fmtTime(iso: string) {
  try {
    return new Date(iso).toLocaleString(undefined, {
      month: "short",
      day: "numeric",
      hour: "numeric",
      minute: "2-digit",
    });
  } catch {
    return iso;
  }
}

export function fmtPreview(msg: TeamMessageItem | null | undefined) {
  if (!msg) return "No messages yet";
  if (msg.body?.trim()) return msg.body.trim();
  if (msg.attachments.length) return `${msg.attachments.length} attachment${msg.attachments.length === 1 ? "" : "s"}`;
  return "Message";
}

export function fmtSize(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export type MessagePerson = {
  username: string;
  nickname?: string | null;
  display_name?: string | null;
};

export function formatGroupMembers(members: MessagePerson[], maxShown = 8): string {
  if (!members.length) return "No members";
  const labels = members.map((m) => authorLabel(m));
  if (labels.length <= maxShown) return labels.join(", ");
  const shown = labels.slice(0, maxShown).join(", ");
  return `${shown} +${labels.length - maxShown} more`;
}

export function authorLabel(author: {
  username: string;
  nickname?: string | null;
  display_name?: string | null;
}) {
  return profileDisplayName(author.username, author);
}

export function fileIcon(contentType: string) {
  if (contentType === "application/pdf") return "PDF";
  if (contentType.startsWith("image/")) return "IMG";
  return "DOC";
}
