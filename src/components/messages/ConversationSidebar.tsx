import type { ConversationSummary } from "../../lib/api";
import { ProfileAvatarImage } from "../ProfileAvatarImage";
import { Button, Panel } from "../ui";
import { ConferenceAvatarStack } from "./ConferenceAvatarStack";
import { IconPaperPlane } from "./MessageIcons";
import { authorLabel, fmtPreview, fmtTime, formatGroupMembers } from "./messageUtils";

type Props = {
  conversations: ConversationSummary[];
  selectedId: number | null;
  loading: boolean;
  viewer: string | null;
  onSelect: (id: number) => void;
  onNewDirect: () => void;
  onNewGroup: () => void;
};

export function ConversationSidebar({
  conversations,
  selectedId,
  loading,
  viewer,
  onSelect,
  onNewDirect,
  onNewGroup,
}: Props) {
  return (
    <Panel className="messages-sidebar">
      <div className="messages-sidebar-head">
        <div>
          <h2 className="messages-sidebar-title">Chats</h2>
          <p className="messages-sidebar-sub">Direct & group conferences</p>
        </div>
        <div className="messages-sidebar-actions">
          <Button
            type="button"
            variant="ghost"
            className="messages-btn-icon"
            onClick={onNewDirect}
            aria-label="New direct message"
            title="New direct message"
          >
            <IconPaperPlane />
          </Button>
          <Button type="button" className="messages-btn-compact" onClick={onNewGroup}>
            Conference
          </Button>
        </div>
      </div>
      <div className="messages-conv-list">
        {loading ? (
          <p className="messages-empty">Loading…</p>
        ) : conversations.length === 0 ? (
          <p className="messages-empty">No chats yet. Start a direct message or group.</p>
        ) : (
          conversations.map((conv) => {
            const isGroup = conv.kind === "group";
            const avatarUser = !isGroup
              ? conv.members.find((m) => m.username !== viewer) ?? conv.members[0]
              : null;
            const active = conv.id === selectedId;
            const unread = conv.unread_count > 0;
            return (
              <button
                key={conv.id}
                type="button"
                className={`messages-conv-item ${active ? "messages-conv-item-active" : ""} ${unread ? "messages-conv-item-unread" : ""}`}
                onClick={() => onSelect(conv.id)}
              >
                <div className="messages-conv-avatar-wrap">
                  {isGroup ? (
                    <ConferenceAvatarStack
                      members={conv.members}
                      sizeClass="h-8 w-8 rounded-lg object-cover ring-2 ring-white text-[10px] shrink-0"
                      max={4}
                    />
                  ) : (
                    avatarUser && (
                      <ProfileAvatarImage
                        profile={avatarUser}
                        label={authorLabel(avatarUser)}
                        sizeClass="h-11 w-11 rounded-xl object-cover ring-2 ring-white text-xs shrink-0"
                      />
                    )
                  )}
                  {unread && <span className="messages-conv-unread-dot" aria-hidden />}
                </div>
                <span className="messages-conv-copy">
                  <span className="messages-conv-name">
                    <span className="truncate">{conv.title}</span>
                  </span>
                  {conv.kind === "group" && (
                    <span
                      className="messages-conv-members truncate"
                      title={formatGroupMembers(conv.members)}
                    >
                      {formatGroupMembers(conv.members)}
                    </span>
                  )}
                  <span className={`messages-conv-preview ${unread ? "messages-conv-preview-unread" : ""}`}>
                    {fmtPreview(conv.last_message)}
                  </span>
                </span>
                <span className="messages-conv-meta">
                  {conv.last_message && (
                    <time className="messages-conv-time">{fmtTime(conv.last_message.created_at)}</time>
                  )}
                  {unread && (
                    <span className="messages-conv-unread-count">{conv.unread_count}</span>
                  )}
                </span>
              </button>
            );
          })
        )}
      </div>
    </Panel>
  );
}
