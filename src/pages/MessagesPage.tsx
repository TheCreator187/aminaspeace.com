import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import {
  clearConversationHistory,
  createConversation,
  deleteConversation,
  deleteTeamMessage,
  fetchConversationMessages,
  fetchConversations,
  fetchMessageParticipants,
  markConversationRead,
  postConversationMessage,
  type ConversationSummary,
  type MessageParticipant,
  type TeamMessageItem,
} from "../lib/api";
import { useAuth } from "../lib/auth";
import { ConversationSidebar } from "../components/messages/ConversationSidebar";
import { MessageThread } from "../components/messages/MessageThread";
import { NewChatModal } from "../components/messages/NewChatModal";
import { SectionTitle } from "../components/ui";
import { useMessageUnread } from "../lib/MessageUnreadContext";

const POLL_MS = 4000;

export function MessagesPage() {
  const { user } = useAuth();
  const { refresh: refreshUnread } = useMessageUnread();
  const [conversations, setConversations] = useState<ConversationSummary[]>([]);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [messages, setMessages] = useState<TeamMessageItem[]>([]);
  const [participants, setParticipants] = useState<MessageParticipant[]>([]);
  const [newMode, setNewMode] = useState<"direct" | "group" | null>(null);
  const [text, setText] = useState("");
  const [files, setFiles] = useState<File[]>([]);
  const [loadingConvs, setLoadingConvs] = useState(true);
  const [loadingMsgs, setLoadingMsgs] = useState(false);
  const [creating, setCreating] = useState(false);
  const [sending, setSending] = useState(false);
  const [clearing, setClearing] = useState(false);
  const [deletingChat, setDeletingChat] = useState(false);
  const [error, setError] = useState("");
  const stickBottomRef = useRef(true);
  const latestIdRef = useRef(0);

  const selected = conversations.find((c) => c.id === selectedId) ?? null;

  const mergeMessages = useCallback((incoming: TeamMessageItem[], replace = false) => {
    setMessages((prev) => {
      const base = replace ? [] : prev;
      const byId = new Map(base.map((m) => [m.id, m]));
      for (const m of incoming) byId.set(m.id, m);
      return [...byId.values()].sort((a, b) => a.id - b.id);
    });
  }, []);

  const loadConversations = useCallback(async () => {
    const data = await fetchConversations();
    setConversations(data.conversations);
    return data.conversations;
  }, []);

  const loadMessages = useCallback(
    async (conversationId: number, replace = true) => {
      setLoadingMsgs(replace);
      try {
        const data = await fetchConversationMessages(conversationId, { limit: 100 });
        mergeMessages(data.messages, replace);
        latestIdRef.current = data.latest_id;
        if (replace && data.latest_id) {
          await markConversationRead(conversationId, data.latest_id);
          await refreshUnread();
        }
      } finally {
        setLoadingMsgs(false);
      }
    },
    [mergeMessages, refreshUnread],
  );

  useEffect(() => {
    Promise.all([loadConversations(), fetchMessageParticipants().then(setParticipants)])
      .catch((e) => setError(e instanceof Error ? e.message : "Could not load messages"))
      .finally(() => setLoadingConvs(false));
  }, [loadConversations]);

  useEffect(() => {
    if (!selectedId) {
      setMessages([]);
      latestIdRef.current = 0;
      return;
    }
    loadMessages(selectedId).catch((e) => setError(e instanceof Error ? e.message : "Could not load chat"));
  }, [selectedId, loadMessages]);

  const poll = useCallback(async () => {
    if (document.visibilityState !== "visible") return;
    try {
      await loadConversations();
      if (selectedId) {
        const data = await fetchConversationMessages(selectedId, { limit: 100 });
        mergeMessages(data.messages, true);
        latestIdRef.current = data.latest_id;
        if (stickBottomRef.current && data.latest_id) {
          await markConversationRead(selectedId, data.latest_id);
          await refreshUnread();
        }
      }
    } catch {
      /* ignore */
    }
  }, [loadConversations, selectedId, mergeMessages, refreshUnread]);

  useEffect(() => {
    const id = window.setInterval(() => void poll(), POLL_MS);
    return () => window.clearInterval(id);
  }, [poll]);

  async function handleCreate(mode: "direct" | "group", memberUsernames: string[], groupName: string) {
    setCreating(true);
    setError("");
    try {
      const conv = await createConversation({
        kind: mode,
        name: mode === "group" ? groupName.trim() || null : null,
        member_usernames: memberUsernames,
      });
      await loadConversations();
      setSelectedId(conv.id);
      setNewMode(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not start chat");
      throw err;
    } finally {
      setCreating(false);
    }
  }

  async function handleDeleteMessage(messageId: number) {
    if (!selectedId) return;
    setError("");
    try {
      await deleteTeamMessage(messageId);
      setMessages((prev) => {
        const next = prev.filter((m) => m.id !== messageId);
        latestIdRef.current = next.at(-1)?.id ?? 0;
        return next;
      });
      await loadConversations();
      await refreshUnread();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not delete message");
    }
  }

  async function handleClearHistory() {
    if (!selectedId) return;
    setClearing(true);
    setError("");
    try {
      await clearConversationHistory(selectedId);
      setMessages([]);
      latestIdRef.current = 0;
      await loadConversations();
      await refreshUnread();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not clear history");
    } finally {
      setClearing(false);
    }
  }

  async function handleDeleteConversation() {
    if (!selectedId || !selected) return;
    setDeletingChat(true);
    setError("");
    try {
      await deleteConversation(selectedId);
      setSelectedId(null);
      setMessages([]);
      latestIdRef.current = 0;
      await loadConversations();
      await refreshUnread();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not delete chat");
    } finally {
      setDeletingChat(false);
    }
  }

  async function handleSend(e: FormEvent) {
    e.preventDefault();
    if (!selectedId) return;
    const trimmed = text.trim();
    if (!trimmed && files.length === 0) return;
    setSending(true);
    setError("");
    try {
      const msg = await postConversationMessage(selectedId, trimmed, files);
      mergeMessages([msg]);
      latestIdRef.current = Math.max(latestIdRef.current, msg.id);
      setText("");
      setFiles([]);
      await loadConversations();
      await refreshUnread();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Send failed");
    } finally {
      setSending(false);
    }
  }

  return (
    <div className="mx-auto flex max-w-6xl flex-col gap-4">
      <SectionTitle kicker="Team" title="Messages">
        Direct messages and group conferences with anyone on the Pure Capital team.
      </SectionTitle>

      {error && (
        <p className="text-sm text-red-600" role="alert">
          {error}
        </p>
      )}

      <div className={`messages-layout${selectedId ? " messages-thread-open" : ""}`}>
        <ConversationSidebar
          conversations={conversations}
          selectedId={selectedId}
          loading={loadingConvs}
          viewer={user}
          onSelect={setSelectedId}
          onNewDirect={() => setNewMode("direct")}
          onNewGroup={() => setNewMode("group")}
        />
        <MessageThread
          conversation={selected}
          messages={messages}
          viewer={user}
          loading={loadingMsgs}
          sending={sending}
          text={text}
          files={files}
          onTextChange={setText}
          onFilesChange={setFiles}
          onSend={(e) => void handleSend(e)}
          onError={setError}
          onStickBottomChange={(v) => {
            stickBottomRef.current = v;
          }}
          onDeleteMessage={(id) => void handleDeleteMessage(id)}
          onClearHistory={() => void handleClearHistory()}
          onDeleteConversation={() => void handleDeleteConversation()}
          onBack={() => setSelectedId(null)}
          clearing={clearing}
          deletingChat={deletingChat}
        />
      </div>

      {newMode && (
        <NewChatModal
          mode={newMode}
          participants={participants}
          creating={creating}
          onClose={() => setNewMode(null)}
          onCreate={handleCreate}
        />
      )}
    </div>
  );
}
