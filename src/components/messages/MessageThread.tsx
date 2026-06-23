import { useRef, useState, type DragEvent, type FormEvent } from "react";
import { downloadMessageAttachment, type ConversationSummary, type TeamMessageItem } from "../../lib/api";
import { ProfileAvatarImage } from "../ProfileAvatarImage";
import { Button, Panel } from "../ui";
import { ConferenceAvatarStack } from "./ConferenceAvatarStack";
import { MessageImageAttachment } from "./MessageImageAttachment";
import { IconAttachment } from "./MessageIcons";
import { authorLabel, fileIcon, fmtSize, fmtTime, formatGroupMembers } from "./messageUtils";

const MAX_FILES = 5;

type Props = {
  conversation: ConversationSummary | null;
  messages: TeamMessageItem[];
  viewer: string | null;
  loading: boolean;
  sending: boolean;
  text: string;
  files: File[];
  onTextChange: (v: string) => void;
  onFilesChange: (files: File[]) => void;
  onSend: (e: FormEvent) => void;
  onError: (msg: string) => void;
  onStickBottomChange: (stick: boolean) => void;
  onDeleteMessage: (messageId: number) => void;
  onClearHistory: () => void;
  onDeleteConversation: () => void;
  clearing: boolean;
  deletingChat: boolean;
  onBack?: () => void;
};

export function MessageThread({
  conversation,
  messages,
  viewer,
  loading,
  sending,
  text,
  files,
  onTextChange,
  onFilesChange,
  onSend,
  onError,
  onStickBottomChange,
  onDeleteMessage,
  onClearHistory,
  onDeleteConversation,
  clearing,
  deletingChat,
  onBack,
}: Props) {
  const listRef = useRef<HTMLDivElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const dragDepthRef = useRef(0);
  const [dragActive, setDragActive] = useState(false);

  function onListScroll() {
    const el = listRef.current;
    if (!el) return;
    onStickBottomChange(el.scrollHeight - el.scrollTop - el.clientHeight < 80);
  }

  function addFiles(list: FileList | null) {
    if (!list?.length) return;
    const merged = [...files, ...list].slice(0, MAX_FILES);
    onFilesChange(merged);
  }

  function onDragEnter(e: DragEvent) {
    e.preventDefault();
    dragDepthRef.current += 1;
    if (e.dataTransfer.types.includes("Files")) setDragActive(true);
  }

  function onDragLeave(e: DragEvent) {
    e.preventDefault();
    dragDepthRef.current -= 1;
    if (dragDepthRef.current <= 0) {
      dragDepthRef.current = 0;
      setDragActive(false);
    }
  }

  function onDrop(e: DragEvent) {
    e.preventDefault();
    dragDepthRef.current = 0;
    setDragActive(false);
    addFiles(e.dataTransfer.files);
  }

  if (!conversation) {
    return (
      <Panel className="messages-panel messages-panel-empty flex flex-col">
        <div className="messages-placeholder">
          <div className="messages-placeholder-icon" aria-hidden>💬</div>
          <p className="text-lg font-semibold text-[var(--color-navy)]">Select a conversation</p>
          <p className="mt-1 max-w-xs text-sm text-[var(--color-muted)]">
            Choose a chat on the left, or start a new direct message or group conference.
          </p>
        </div>
      </Panel>
    );
  }

  const isGroup = conversation.kind === "group";
  const headAvatar = !isGroup
    ? conversation.members.find((m) => m.username !== viewer) ?? conversation.members[0]
    : null;
  const chatBusy = clearing || deletingChat;
  const deleteChatLabel = conversation.kind === "group" ? "Delete group" : "Delete chat";

  return (
    <Panel className="messages-panel flex flex-col">
      <header className="messages-chat-head">
        <div className="flex items-center gap-3 min-w-0">
          {onBack && (
            <button type="button" className="messages-back-btn" onClick={onBack} aria-label="Back to chats">
              ←
            </button>
          )}
          {isGroup ? (
            <ConferenceAvatarStack
              members={conversation.members}
              sizeClass="h-10 w-10 rounded-xl object-cover ring-2 ring-white/80 text-xs shrink-0 shadow-sm"
            />
          ) : (
            headAvatar && (
              <ProfileAvatarImage
                profile={headAvatar}
                label={conversation.title}
                sizeClass="h-11 w-11 rounded-xl object-cover ring-2 ring-white/80 text-sm shrink-0 shadow-sm"
              />
            )
          )}
          <div className="min-w-0 flex-1">
            <h2 className="truncate text-base font-bold text-white">{conversation.title}</h2>
            <p
              className="truncate text-xs text-white/75"
              title={conversation.kind === "group" ? formatGroupMembers(conversation.members) : undefined}
            >
              {conversation.kind === "group"
                ? formatGroupMembers(conversation.members)
                : "Direct message · private"}
            </p>
          </div>
          <div className="messages-chat-actions">
            {messages.length > 0 && (
              <button
                type="button"
                className="messages-clear-history-btn"
                disabled={chatBusy}
                onClick={() => {
                  if (
                    window.confirm(
                      "Clear all messages in this chat? Messages and attachments are removed for everyone, but the conversation stays in your list.",
                    )
                  ) {
                    onClearHistory();
                  }
                }}
              >
                {clearing ? "Clearing…" : "Clear history"}
              </button>
            )}
            <button
              type="button"
              className="messages-delete-chat-btn"
              disabled={chatBusy}
              onClick={() => {
                const prompt =
                  conversation.kind === "group"
                    ? "Delete this group chat for all members? All messages and attachments will be permanently removed."
                    : "Delete this conversation for both participants? All messages and attachments will be permanently removed.";
                if (window.confirm(prompt)) onDeleteConversation();
              }}
            >
              {deletingChat ? "Deleting…" : deleteChatLabel}
            </button>
          </div>
        </div>
      </header>

      <div
        ref={listRef}
        className={`messages-list messages-drop-zone${dragActive ? " messages-drop-zone-active" : ""}`}
        onScroll={onListScroll}
        onDragEnter={onDragEnter}
        onDragOver={(e) => e.preventDefault()}
        onDragLeave={onDragLeave}
        onDrop={onDrop}
      >
        {dragActive && (
          <div className="messages-drop-overlay" aria-hidden>
            <span>Drop files to attach</span>
          </div>
        )}
        {loading ? (
          <p className="messages-empty">Loading messages…</p>
        ) : messages.length === 0 ? (
          <p className="messages-empty">No messages yet. Say hello or drop files anywhere in this area.</p>
        ) : (
          messages.map((msg) => {
            const mine = msg.author.username === viewer;
            const label = authorLabel(msg.author);
            const showAvatar = isGroup || !mine;
            const showAuthor = isGroup || !mine;
            return (
              <article
                key={msg.id}
                className={`message-row ${mine ? "message-row-mine" : "message-row-theirs"}${isGroup ? " message-row-group" : ""}`}
              >
                {showAvatar && (
                  <ProfileAvatarImage
                    profile={msg.author}
                    label={label}
                    sizeClass="h-9 w-9 rounded-lg object-cover ring-1 ring-[var(--color-line)] text-xs shrink-0 mt-auto"
                  />
                )}
                <div className={`message-bubble ${mine ? "message-bubble-mine" : "message-bubble-theirs"}`}>
                  {showAuthor && (
                    <header className="message-meta">
                      <span className="message-author">{mine && isGroup ? "You" : label}</span>
                      {msg.author.role === "admin" && <span className="message-admin-pill">Admin</span>}
                    </header>
                  )}
                  {msg.body && <p className="message-body">{msg.body}</p>}
                  {msg.attachments.length > 0 && (
                    <ul className="message-attachments">
                      {msg.attachments.map((a) => (
                        <li key={a.id}>
                          {a.content_type.startsWith("image/") ? (
                            <MessageImageAttachment
                              attachmentId={a.id}
                              filename={a.filename}
                              onError={onError}
                            />
                          ) : (
                            <button
                              type="button"
                              className="message-attachment"
                              onClick={() =>
                                void downloadMessageAttachment(a.id, a.filename).catch((err) =>
                                  onError(err instanceof Error ? err.message : "Download failed"),
                                )
                              }
                            >
                              <span className="message-attachment-icon">{fileIcon(a.content_type)}</span>
                              <span className="message-attachment-name">{a.filename}</span>
                              <span className="message-attachment-size">{fmtSize(a.size_bytes)}</span>
                            </button>
                          )}
                        </li>
                      ))}
                    </ul>
                  )}
                  <footer className="message-footer">
                    <time className="message-time-inline">{fmtTime(msg.created_at)}</time>
                    {mine && (
                      <button
                        type="button"
                        className="message-delete-btn"
                        aria-label="Delete message"
                        title="Delete message"
                        onClick={() => {
                          if (window.confirm("Delete this message?")) onDeleteMessage(msg.id);
                        }}
                      >
                        Delete
                      </button>
                    )}
                  </footer>
                </div>
              </article>
            );
          })
        )}
      </div>

      {files.length > 0 && (
        <ul className="messages-file-chips">
          {files.map((f, i) => (
            <li key={`${f.name}-${i}`} className="messages-file-chip">
              <span className="truncate">{f.name}</span>
              <button
                type="button"
                aria-label={`Remove ${f.name}`}
                onClick={() => onFilesChange(files.filter((_, idx) => idx !== i))}
              >
                ×
              </button>
            </li>
          ))}
        </ul>
      )}

      <form onSubmit={onSend} className="messages-compose">
        <div className="messages-compose-row">
          <textarea
            className="messages-input"
            rows={2}
            placeholder="Write a message…"
            value={text}
            onChange={(e) => onTextChange(e.target.value)}
            disabled={sending}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                if (text.trim() || files.length) onSend(e as unknown as FormEvent);
              }
            }}
          />
          <div className="messages-compose-tools">
            <label className="messages-tool-btn" title="Attach files" aria-label="Attach files">
              <input
                ref={fileRef}
                type="file"
                className="sr-only"
                multiple
                accept="image/*,.pdf,.doc,.docx,.xls,.xlsx,.pptx,.txt,.zip"
                onChange={(e) => {
                  addFiles(e.target.files);
                  if (fileRef.current) fileRef.current.value = "";
                }}
              />
              <IconAttachment className="messages-tool-icon" />
            </label>
            <Button type="submit" disabled={sending || (!text.trim() && files.length === 0)}>
              {sending ? "…" : "Send"}
            </Button>
          </div>
        </div>
        <p className="messages-compose-hint">
          Drag files into the message area above · any image, PDF, Office, ZIP · up to 10 MB · Enter to send
        </p>
      </form>
    </Panel>
  );
}
