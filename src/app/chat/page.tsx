"use client";

import { FormEvent, useCallback, useEffect, useState } from "react";
import { useGlobalLanguage } from "@/components/GlobalLanguageProvider";

type Conversation = {
  id: string;
  conversation_type: "direct" | "group" | "company" | "business";
  purchase_order_id?: string | null;
  circle_id?: string | null;
  hub_id?: string | null;
  title: string;
  last_message: string;
  last_message_at: string | null;
  unread_count: number;
  member_count: number;
  blocked: boolean;
  viewer_blocked: boolean;
  blocked_by_other: boolean;
};

type ChatMember = {
  user_id: number;
  role: string;
  display_name: string;
  username: string | null;
  last_read_at: string | null;
};

type Reaction = {
  reaction: string;
  count: number;
  viewer_reacted: boolean;
};

type ChatMessage = {
  id: string;
  sender_id: number;
  sender_name: string;
  content: string;
  created_at: string;
  edited_at: string | null;
  deleted_at: string | null;
  canEdit: boolean;
  reactions: Reaction[];
};

function timeLabel(value: string | null) {
  if (!value) return "";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "" : date.toLocaleString();
}

export default function ChatPage() {
  const { t } = useGlobalLanguage();
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [selectedId, setSelectedId] = useState("");
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [members, setMembers] = useState<ChatMember[]>([]);
  const [viewerId, setViewerId] = useState(0);
  const [draft, setDraft] = useState("");
  const [directUsername, setDirectUsername] = useState("");
  const [externalCompanyId, setExternalCompanyId] = useState("");
  const [inboxFilter, setInboxFilter] = useState("all");
  const [groupTitle, setGroupTitle] = useState("");
  const [groupUsernames, setGroupUsernames] = useState("");
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [reportMessageId, setReportMessageId] = useState("");
  const [editingMessageId, setEditingMessageId] = useState("");
  const [editingDraft, setEditingDraft] = useState("");

  const selected = conversations.find((item) => item.id === selectedId) || null;

  const loadConversations = useCallback(async () => {
    const response = await fetch("/api/chat", { credentials: "same-origin", cache: "no-store" });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || "Unable to load conversations.");
    setConversations(Array.isArray(data.conversations) ? data.conversations : []);
    if (typeof data.viewerId === "number") setViewerId(data.viewerId);
  }, []);

  const loadMessages = useCallback(async (conversationId: string, markRead = false) => {
    const response = await fetch("/api/chat?conversationId=" + encodeURIComponent(conversationId), {
      credentials: "same-origin",
      cache: "no-store",
    });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || "Unable to load messages.");
    setMessages(Array.isArray(data.messages) ? data.messages : []);
    setMembers(Array.isArray(data.members) ? data.members : []);
    if (typeof data.viewerId === "number") setViewerId(data.viewerId);
    if (markRead) {
      await fetch("/api/chat", {
        method: "PATCH",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "read", conversationId }),
      });
      await loadConversations();
    }
  }, [loadConversations]);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const conversationId = params.get("conversationId");
    if (conversationId) setSelectedId(conversationId);
  }, []);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        setLoading(true);
        setError("");
        await loadConversations();
      } catch (err) {
        if (active) setError(err instanceof Error ? err.message : "Unable to load Chat.");
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => { active = false; };
  }, [loadConversations]);

  useEffect(() => {
    if (!selectedId) {
      setMessages([]);
      setMembers([]);
      return;
    }

    let active = true;
    const refreshMessages = async (markRead = false) => {
      try {
        await loadMessages(selectedId, markRead);
      } catch (err) {
        if (active) setError(err instanceof Error ? err.message : "Unable to refresh messages.");
      }
    };
    const refreshInbox = async () => {
      try {
        await loadConversations();
      } catch (err) {
        if (active) setError(err instanceof Error ? err.message : "Unable to refresh conversations.");
      }
    };

    // Initial read updates the inbox itself; avoid issuing a duplicate inbox request.
    void refreshMessages(true);
    const messageTimer = window.setInterval(() => void refreshMessages(false), 5000);
    const inboxTimer = window.setInterval(() => void refreshInbox(), 15000);

    return () => {
      active = false;
      window.clearInterval(messageTimer);
      window.clearInterval(inboxTimer);
    };
  }, [selectedId, loadMessages, loadConversations]);

  async function postAction(body: Record<string, unknown>, method: "POST" | "PATCH" = "POST") {
    const response = await fetch("/api/chat", {
      method,
      credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || "Chat action failed.");
    return data;
  }

  async function createDirect(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const data = await postAction({ action: "createDirect", username: directUsername });
      setDirectUsername("");
      setSelectedId(data.conversationId);
      await loadConversations();
      setNotice("Direct conversation opened.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to start conversation.");
    } finally {
      setBusy(false);
    }
  }

  async function createGroup(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const usernames = groupUsernames.split(/[\s,;]+/).map((value) => value.trim()).filter(Boolean);
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const data = await postAction({ action: "createGroup", title: groupTitle, usernames });
      setGroupTitle("");
      setGroupUsernames("");
      setSelectedId(data.conversationId);
      await loadConversations();
      setNotice("Group conversation created.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to create group.");
    } finally {
      setBusy(false);
    }
  }

  async function createBusinessConversation(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const data = await postAction({ action: "createBusinessConversation", companyPublicId: externalCompanyId });
      setExternalCompanyId("");
      setSelectedId(data.conversationId);
      await loadConversations();
      setNotice("Business conversation opened.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to open Business Chat.");
    } finally {
      setBusy(false);
    }
  }

  async function createCompanyConversation() {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const data = await postAction({ action: "createCompany" });
      setSelectedId(data.conversationId);
      await loadConversations();
      setNotice("Company conversation opened.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to create company conversation.");
    } finally {
      setBusy(false);
    }
  }

  async function sendMessage(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const content = draft.trim();
    if (!content || !selectedId || busy || selected?.blocked) return;
    setBusy(true);
    setError("");
    try {
      await postAction({ action: "message", conversationId: selectedId, content });
      setDraft("");
      await Promise.all([loadMessages(selectedId, false), loadConversations()]);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to send message.");
    } finally {
      setBusy(false);
    }
  }

  async function reactToMessage(messageId: string, reaction: string) {
    try {
      await postAction({ action: "react", messageId, reaction });
      if (selectedId) await loadMessages(selectedId, false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to add reaction.");
    }
  }

  async function saveEdit(event: FormEvent<HTMLFormElement>, messageId: string) {
    event.preventDefault();
    const content = editingDraft.trim();
    if (!content) return;
    try {
      await postAction({ action: "editMessage", messageId, content }, "PATCH");
      setEditingMessageId("");
      setEditingDraft("");
      if (selectedId) await loadMessages(selectedId, false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to edit message.");
    }
  }

  async function removeMessage(messageId: string) {
    try {
      const response = await fetch("/api/chat?messageId=" + encodeURIComponent(messageId), {
        method: "DELETE",
        credentials: "same-origin",
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Unable to remove message.");
      if (selectedId) await loadMessages(selectedId, false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to remove message.");
    }
  }

  async function reportMessage(messageId: string) {
    try {
      await postAction({ action: "reportMessage", messageId, reason: "other" });
      setNotice("Message report submitted.");
      setReportMessageId("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to report message.");
    }
  }

  async function toggleBlockOtherMember() {
    const other = members.find((member) => member.user_id !== viewerId);
    if (!other || !selected) return;
    setBusy(true);
    setError("");
    try {
      await postAction({
        action: selected.viewer_blocked ? "unblockUser" : "blockUser",
        userId: other.user_id,
      });
      await Promise.all([loadConversations(), loadMessages(selectedId, false)]);
      setNotice(selected.viewer_blocked ? "Account unblocked." : "This account is blocked. Direct messages are disabled.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to update block status.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="module-page blin9-chat-page">
      <header className="module-page-header blin9-chat-header">
        <a href="/dashboard">← Workspace</a>
        <span>BUSINESS MESSAGING</span>
        <h1>BLIN9 {t("chat")}<span>.</span></h1>
        <p>Private direct messages, group conversations, and company-wide communication.</p>
      </header>

      <div className="blin9-chat-layout grid grid-cols-1 gap-5 lg:grid-cols-[320px_minmax(0,1fr)]">
        <aside className="space-y-4">
          <section className="module-panel">
            <h2>Start a conversation</h2>
            <form onSubmit={(event) => void createDirect(event)} className="space-y-2">
              <input aria-label="BLIN9 username" placeholder="BLIN9 username" value={directUsername} onChange={(event) => setDirectUsername(event.target.value)} minLength={3} maxLength={30} required />
              <button className="w-full" disabled={busy}>Open direct message</button>
            </form>
            <div className="my-4 border-t border-white/10" />
            <form onSubmit={(event) => void createGroup(event)} className="space-y-2">
              <input aria-label="Group name" placeholder="Group name" value={groupTitle} onChange={(event) => setGroupTitle(event.target.value)} maxLength={160} minLength={2} required />
              <textarea aria-label="Group member usernames" placeholder="Member usernames, separated by commas" value={groupUsernames} onChange={(event) => setGroupUsernames(event.target.value)} rows={2} />
              <button className="w-full" disabled={busy}>Create group</button>
            </form>
            <button type="button" className="module-chip mt-3 w-full" disabled={busy} onClick={() => void createCompanyConversation()}>
              Open company conversation
            </button>
            <div className="my-4 border-t border-white/10" />
            <form onSubmit={(event) => void createBusinessConversation(event)} className="space-y-2">
              <p className="text-xs font-semibold uppercase tracking-wider text-cyan-300">External Business Chat</p>
              <input aria-label="External Company BLIN9 ID" placeholder="External Company ID · BLIN9-C-…" value={externalCompanyId} onChange={(event) => setExternalCompanyId(event.target.value.toUpperCase())} minLength={20} maxLength={20} required />
              <button className="w-full" disabled={busy || !externalCompanyId.trim()}>Open company-to-company chat</button>
              <p className="text-xs text-slate-500">Requires an active Owner/Admin role in your company. Only active company Owners/Admins are included.</p>
            </form>
          </section>

          <section className="module-panel">
            <div className="module-toolbar">
              <h2>Unified Inbox</h2>
              <span className="module-chip">{conversations.length}</span>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {(["all","personal","group","business","circle","hub"] as const).map((filter) => (
                <button key={filter} type="button" onClick={() => setInboxFilter(filter)} aria-pressed={inboxFilter === filter} className="module-chip">
                  {filter === "all" ? "All" : filter === "personal" ? "Personal" : filter[0].toUpperCase() + filter.slice(1)}
                </button>
              ))}
            </div>
            {loading ? <p>Loading conversations…</p> : conversations.length === 0 ? (
              <p>No conversations yet. Start with a BLIN9 username.</p>
            ) : (
              <div className="space-y-2">
                {conversations.filter((conversation) => inboxFilter === "all" || (inboxFilter === "personal" && conversation.conversation_type === "direct") || (inboxFilter === "group" && conversation.conversation_type === "group" && !conversation.circle_id && !conversation.hub_id) || (inboxFilter === "business" && (conversation.conversation_type === "business" || conversation.conversation_type === "company")) || (inboxFilter === "circle" && Boolean(conversation.circle_id)) || (inboxFilter === "hub" && Boolean(conversation.hub_id))).map((conversation) => (
                  <button
                    type="button"
                    key={conversation.id}
                    onClick={() => setSelectedId(conversation.id)}
                    className={`w-full rounded-xl border p-3 text-left transition ${selectedId === conversation.id ? "border-blue-400/40 bg-blue-500/10" : "border-white/5 bg-white/[0.025] hover:border-white/15"}`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <strong className="truncate text-sm text-white">{conversation.title}</strong>
                      <span className="text-[10px] text-slate-500">{conversation.circle_id ? "circle" : conversation.hub_id ? "hub" : conversation.conversation_type}</span>
                    </div>
                    <p className="mt-1 truncate text-xs text-slate-400">{conversation.last_message || "No messages yet"}</p>
                    <div className="mt-2 flex items-center justify-between">
                      <span className="text-[10px] text-slate-600">{timeLabel(conversation.last_message_at)}</span>
                      {conversation.unread_count > 0 && <span className="rounded-full bg-blue-500 px-2 py-0.5 text-[10px] font-bold text-white">{conversation.unread_count}</span>}
                    </div>
                  </button>
                ))}
              </div>
            )}
          </section>
        </aside>

        <section className="module-panel blin9-chat-thread flex min-h-[620px] flex-col">
          {!selected ? (
            <div className="flex flex-1 flex-col items-center justify-center py-20 text-center">
              <span className="mb-4 text-4xl text-blue-300">✉</span>
              <h2>Choose a conversation</h2>
              <p className="mt-2 max-w-sm text-sm leading-6 text-slate-400">Your direct, group, and company conversations will appear here.</p>
            </div>
          ) : (
            <>
              <div className="module-toolbar border-b border-white/10 pb-4">
                <div>
                  <span className="module-chip">{selected.conversation_type}</span>
                  <h2 className="mt-2">{selected.title}</h2>
                  <p className="text-xs text-slate-500">{members.length} members{selected.purchase_order_id ? " · Linked to Market purchase order" : ""}</p>
                  {selected.purchase_order_id && (
                    <div className="mt-2 flex flex-wrap gap-2">
                      <a className="module-chip" href={"/market?view=orders&orderId=" + encodeURIComponent(selected.purchase_order_id)}>Market order</a>
                      <a className="module-chip" href="/logistics">Logistics</a>
                      <a className="module-chip" href="/finance">Finance</a>
                    </div>
                  )}
                  {selected.circle_id && <div className="mt-2"><a className="module-chip" href="/circle">Open Circle</a></div>}
                  {selected.hub_id && <div className="mt-2"><a className="module-chip" href="/hub">Open Hub</a></div>}
                </div>
                {selected.conversation_type === "direct" && (
                  <button type="button" className="module-chip" disabled={busy || selected.blocked && !selected.viewer_blocked} onClick={() => void toggleBlockOtherMember()}>
                    {selected.viewer_blocked ? "Unblock" : selected.blocked_by_other ? "Blocked by other account" : "Block"}
                  </button>
                )}
              </div>

              <div className="flex-1 space-y-3 overflow-y-auto py-5">
                {messages.length === 0 ? <p className="py-10 text-center text-sm text-slate-500">No messages yet. Say hello.</p> : messages.map((message) => (
                  <article key={message.id} className={`max-w-[90%] rounded-2xl p-3 sm:max-w-[78%] ${message.sender_id === viewerId ? "ml-auto bg-blue-600/20 text-blue-50" : "mr-auto bg-[#112238] text-slate-200"}`}>
                    <div className="mb-1 flex items-center justify-between gap-4">
                      <strong className="text-xs">{message.sender_id === viewerId ? "You" : message.sender_name}</strong>
                      <time className="text-[10px] text-slate-500">{timeLabel(message.created_at)}</time>
                    </div>
                    {editingMessageId === message.id ? (
                      <form onSubmit={(event) => void saveEdit(event, message.id)} className="mt-2 space-y-2">
                        <textarea aria-label="Edit message" value={editingDraft} onChange={(event) => setEditingDraft(event.target.value)} maxLength={5000} rows={3} className="w-full" />
                        <div className="flex justify-end gap-2">
                          <button type="button" className="module-chip" onClick={() => setEditingMessageId("")}>Cancel</button>
                          <button type="submit" disabled={!editingDraft.trim()}>Save edit</button>
                        </div>
                      </form>
                    ) : (
                      <p className="whitespace-pre-wrap break-words text-sm leading-6">{message.content}</p>
                    )}
                    {message.edited_at && <small className="text-[10px] text-slate-500">Edited</small>}
                    {message.reactions?.length > 0 && (
                      <div className="mt-2 flex flex-wrap gap-1">
                        {message.reactions.map((reaction) => (
                          <span key={reaction.reaction} className="rounded-full border border-white/10 px-2 py-1 text-[10px]">
                            {reaction.reaction} · {reaction.count}
                          </span>
                        ))}
                      </div>
                    )}
                    {!message.deleted_at && (
                      <div className="mt-2 flex flex-wrap gap-2">
                        <button type="button" className="text-[10px] text-slate-400 hover:text-blue-300" onClick={() => void reactToMessage(message.id, "like")}>Like</button>
                        <button type="button" className="text-[10px] text-slate-400 hover:text-pink-300" onClick={() => void reactToMessage(message.id, "love")}>Love</button>
                        {message.canEdit && (
                          <>
                            <button type="button" className="text-[10px] text-slate-400 hover:text-blue-300" onClick={() => { setEditingMessageId(message.id); setEditingDraft(message.content); }}>Edit</button>
                            <button type="button" className="text-[10px] text-slate-400 hover:text-rose-300" onClick={() => void removeMessage(message.id)}>Remove</button>
                          </>
                        )}
                        <button type="button" className="text-[10px] text-slate-500 hover:text-rose-300" onClick={() => setReportMessageId(reportMessageId === message.id ? "" : message.id)}>Report</button>
                        {reportMessageId === message.id && <button type="button" className="text-[10px] text-rose-300" onClick={() => void reportMessage(message.id)}>Confirm report</button>}
                      </div>
                    )}
                  </article>
                ))}
              </div>

              {selected.blocked ? (
                <p className="border-t border-white/10 pt-4 text-sm text-rose-300">Messaging is disabled because one account has blocked the other.</p>
              ) : (
                <form onSubmit={(event) => void sendMessage(event)} className="border-t border-white/10 pt-4">
                  <div className="flex flex-col gap-2 sm:flex-row">
                    <textarea aria-label="Write a message" rows={2} maxLength={5000} value={draft} onChange={(event) => setDraft(event.target.value)} placeholder="Write a message…" className="min-w-0 flex-1" />
                    <button type="submit" disabled={busy || !draft.trim()} className="sm:self-end">Send</button>
                  </div>
                </form>
              )}
            </>
          )}
        </section>
      </div>

      {error && (
        <div role="alert" className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-rose-400/20 bg-rose-500/5 p-3 text-sm text-rose-200">
          <span>{error}</span>
          <button
            type="button"
            className="module-chip"
            disabled={loading}
            onClick={() => {
              setLoading(true);
              setError("");
              void loadConversations()
                .catch((err) => setError(err instanceof Error ? err.message : "Unable to load Chat."))
                .finally(() => setLoading(false));
            }}
          >
            Retry
          </button>
        </div>
      )}
      {notice && <p role="status" className="mt-4 text-sm text-emerald-300">{notice}</p>}
      <section className="module-panel mt-5">
        <p className="text-xs leading-6 text-slate-500">Personal chats are available after a connection request is accepted. Group conversations are limited to your accepted connections. Circle, Hub, and company workspaces follow their own membership permissions.</p>
      </section>
    </main>
  );
}
