"use client";

import { FormEvent, useCallback, useEffect, useState } from "react";
import { useGlobalLanguage } from "@/components/GlobalLanguageProvider";
import { useRouter } from "next/navigation";

type Circle = {
  id: string;
  name: string;
  description: string;
  visibility: "public" | "private";
  membership_status: "none" | "pending" | "active" | "banned";
  member_count: number;
  role?: "owner" | "moderator" | "member" | null;
};

type CirclePost = {
  id: string;
  content: string;
  created_at: string;
  author_name: string | null;
};

type CircleMember = {
  user_id: number;
  role: string;
  status: string;
  joined_at: string | null;
  display_name: string | null;
};

type CircleInvitation = { id: string; circle_id: string; circle_name: string; inviter_name: string; created_at: string };

type CircleDetail = {
  circle: Circle;
  posts: CirclePost[];
  canReadPosts: boolean;
  members: CircleMember[];
};

export default function CirclePage() {
  const { t } = useGlobalLanguage();
  const router = useRouter();
  const [circles, setCircles] = useState<Circle[]>([]);
  const [invitations, setInvitations] = useState<CircleInvitation[]>([]);
  const [inviteUsername, setInviteUsername] = useState("");
  const [selected, setSelected] = useState<CircleDetail | null>(null);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [visibility, setVisibility] = useState<"public" | "private">("public");
  const [query, setQuery] = useState("");
  const [postContent, setPostContent] = useState("");
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const loadInvitations = useCallback(async () => {
    const response = await fetch("/api/circle?view=invitations", { cache: "no-store", credentials: "same-origin" });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || "Unable to load invitations.");
    setInvitations(Array.isArray(data.invitations) ? data.invitations : []);
  }, []);

  const loadCircles = useCallback(async () => {
    const response = await fetch("/api/circle?q=" + encodeURIComponent(query), {
      cache: "no-store",
      credentials: "same-origin",
    });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || "Unable to load Circle.");
    setCircles(Array.isArray(data.circles) ? data.circles : []);
  }, [query]);

  const openCircle = useCallback(async (circleId: string) => {
    const response = await fetch("/api/circle?circleId=" + encodeURIComponent(circleId), {
      cache: "no-store",
      credentials: "same-origin",
    });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || "Unable to open this Circle.");
    setSelected(data as CircleDetail);
  }, []);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        setLoading(true);
        setError("");
        await Promise.all([loadCircles(), loadInvitations()]);
      } catch (err) {
        if (active) setError(err instanceof Error ? err.message : "Unable to load Circle.");
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => { active = false; };
  }, [loadCircles, loadInvitations]);

  async function postJson(url: string, body: Record<string, unknown>, method = "POST") {
    const response = await fetch(url, {
      method,
      credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || "The action could not be completed.");
    return data;
  }

  async function openCircleChat() {
    if (!selected || selected.circle.membership_status !== "active") return;
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/chat", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "createCircleConversation", circleId: selected.circle.id }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Unable to open Circle Chat.");
      router.push("/chat?conversationId=" + encodeURIComponent(data.conversationId));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to open Circle Chat.");
    } finally {
      setBusy(false);
    }
  }

  async function createCircle(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const data = await postJson("/api/circle", { action: "create", name, description, visibility });
      setName("");
      setDescription("");
      setMessage("Circle created.");
      await loadCircles();
      if (data.circle?.id) await openCircle(data.circle.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to create Circle.");
    } finally {
      setBusy(false);
    }
  }

  async function joinCircle(circle: Circle) {
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const result = await postJson("/api/circle", { action: "join", circleId: circle.id });
      setMessage(result.status === "pending" ? "Join request sent. The owner must approve it." : "You joined the Circle.");
      await loadCircles();
      await openCircle(circle.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to join Circle.");
    } finally {
      setBusy(false);
    }
  }

  async function inviteConnection(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selected) return;
    setBusy(true); setError(""); setMessage("");
    try {
      await postJson("/api/circle", { action: "invite", circleId: selected.circle.id, username: inviteUsername });
      setInviteUsername("");
      setMessage("Invitation sent to your Connect connection.");
    } catch (err) { setError(err instanceof Error ? err.message : "Unable to invite connection."); }
    finally { setBusy(false); }
  }

  async function respondInvitation(invitationId: string, decision: "accept" | "decline") {
    setBusy(true); setError(""); setMessage("");
    try {
      await postJson("/api/circle", { action: "respondInvitation", invitationId, decision }, "PATCH");
      setMessage(decision === "accept" ? "You joined the Circle." : "Invitation declined.");
      await Promise.all([loadInvitations(), loadCircles()]);
    } catch (err) { setError(err instanceof Error ? err.message : "Unable to respond to invitation."); }
    finally { setBusy(false); }
  }

  async function leaveCircle() {
    if (!selected || selected.circle.role === "owner") return;
    setBusy(true);
    setError("");
    setMessage("");
    try {
      await postJson("/api/circle", { action: "leave", circleId: selected.circle.id });
      setMessage("You left this Circle.");
      setSelected(null);
      await loadCircles();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to leave Circle.");
    } finally {
      setBusy(false);
    }
  }

  async function publishPost(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selected) return;
    setBusy(true);
    setError("");
    setMessage("");
    try {
      await postJson("/api/circle", {
        action: "post",
        circleId: selected.circle.id,
        content: postContent,
      });
      setPostContent("");
      setMessage("Your post was published.");
      await openCircle(selected.circle.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to publish post.");
    } finally {
      setBusy(false);
    }
  }

  async function manageMember(userId: number, action: "approve" | "ban" | "remove" | "promoteModerator" | "removeModerator") {
    if (!selected) return;
    setBusy(true);
    setError("");
    setMessage("");
    try {
      await postJson("/api/circle", {
        circleId: selected.circle.id,
        userId,
        action: action === "promoteModerator" || action === "removeModerator" ? "setModerator" : action,
        role: action === "promoteModerator" ? "moderator" : "member",
      }, "PATCH");
      setMessage(action === "approve" ? "Membership approved." : action === "ban" ? "Member blocked." : action === "remove" ? "Member removed." : action === "promoteModerator" ? "Moderator role assigned." : "Moderator role removed.");
      await openCircle(selected.circle.id);
      await loadCircles();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to manage member.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="module-page">
      <header className="module-page-header">
        <nav className="module-toolbar">
          <a href="/dashboard">← Workspace</a>
          <a href="/chat">✉ Circle Inbox</a>
        </nav>
        <span>BLIN9 COMMUNITY</span>
        <h1>{t("circle")}<span>.</span></h1>
        <p>Discover communities, request access, share knowledge, and manage your members.</p>
      </header>

      <section className="module-panel">
        <div className="module-toolbar"><div><h2>Circle invitations</h2><p>Invitations are sent to accepted Connect connections and can be accepted from either account type.</p></div><span className="module-chip">{invitations.length} pending</span></div>
        {invitations.length === 0 ? <p>No pending Circle invitations.</p> : invitations.map((invitation) => (
          <article className="module-list-item" key={invitation.id}>
            <div><h3>{invitation.circle_name}</h3><p>Invited by {invitation.inviter_name}</p><small>{new Date(invitation.created_at).toLocaleString()}</small></div>
            <div className="module-toolbar">
              <button type="button" disabled={busy} onClick={() => void respondInvitation(invitation.id, "accept")}>Accept</button>
              <button type="button" className="module-chip" disabled={busy} onClick={() => void respondInvitation(invitation.id, "decline")}>Decline</button>
            </div>
          </article>
        ))}
      </section>

      <section className="module-panel">
        <h2>Create a Circle</h2>
        <p>Build a public community or a private space with owner-approved membership.</p>
        <form onSubmit={createCircle}>
          <input
            aria-label="Circle name"
            placeholder="Community name"
            value={name}
            onChange={(event) => setName(event.target.value)}
            minLength={3}
            maxLength={120}
            required
          />
          <textarea
            aria-label="Description"
            placeholder="What is this community about?"
            value={description}
            onChange={(event) => setDescription(event.target.value)}
            maxLength={2000}
          />
          <select value={visibility} onChange={(event) => setVisibility(event.target.value as "public" | "private")}>
            <option value="public">Public — members can join</option>
            <option value="private">Private — request to join</option>
          </select>
          <button disabled={busy}>Create Circle</button>
        </form>
      </section>

      <section className="module-panel">
        <div className="module-toolbar">
          <div>
            <h2>Discover communities</h2>
            <p>Search public Circles and private Circles you have requested to join.</p>
          </div>
          <span className="module-chip">{circles.length} Circles</span>
        </div>
        <input
          aria-label="Search Circle"
          placeholder="Search communities"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
        />
        {loading ? <p>Loading communities…</p> : circles.length === 0 ? (
          <p>No communities found.</p>
        ) : circles.map((circle) => (
          <article className="module-list-item" key={circle.id}>
            <div>
              <h3>{circle.name}</h3>
              <p>{circle.description || "No description provided."}</p>
              <small>{circle.visibility} · {circle.member_count} members · {circle.membership_status}</small>
            </div>
            <div className="module-toolbar">
              <button type="button" className="module-chip" onClick={() => {
                setError("");
                void openCircle(circle.id).catch((err) => setError(err instanceof Error ? err.message : "Unable to open Circle."));
              }}>Open</button>
              {circle.membership_status === "none" && (
                <button type="button" disabled={busy} onClick={() => void joinCircle(circle)}>
                  {circle.visibility === "private" ? "Request to join" : "Join"}
                </button>
              )}
            </div>
          </article>
        ))}
      </section>

      {selected && (
        <section className="module-panel">
          <div className="module-toolbar">
            <div>
              <span className="module-chip">{selected.circle.visibility} CIRCLE</span>
              <h2>{selected.circle.name}</h2>
              <p>{selected.circle.description}</p>
              <small>{selected.circle.membership_status} · {selected.circle.member_count} members</small>
            </div>
            {selected.circle.membership_status === "active" && (
              <button type="button" className="module-chip" disabled={busy} onClick={() => void openCircleChat()}>Open Circle Chat</button>
            )}
            {selected.circle.membership_status === "active" && selected.circle.role !== "owner" && (
              <button type="button" className="module-chip" disabled={busy} onClick={() => void leaveCircle()}>Leave Circle</button>
            )}
            <button type="button" className="module-chip" onClick={() => setSelected(null)}>Close</button>
          </div>

          {!selected.canReadPosts ? (
            <p>Your request is awaiting owner approval. Community posts will become available after you are accepted.</p>
          ) : (
            <>
              {selected.circle.membership_status === "active" && (
                <form onSubmit={publishPost}>
                  <h3>Share with this Circle</h3>
                  <textarea
                    aria-label="Circle post"
                    placeholder="Write an update or start a discussion…"
                    value={postContent}
                    onChange={(event) => setPostContent(event.target.value)}
                    maxLength={5000}
                    required
                  />
                  <button disabled={busy}>Publish post</button>
                </form>
              )}
              <div className="module-toolbar">
                <h3>Community discussion</h3>
                <span className="module-chip">{selected.posts.length} posts</span>
              </div>
              {selected.posts.length === 0 ? <p>No posts yet. Start the discussion.</p> : selected.posts.map((post) => (
                <article className="module-list-item" key={post.id}>
                  <div>
                    <p>{post.content}</p>
                    <small>{post.author_name || "BLIN9 member"} · {new Date(post.created_at).toLocaleString()}</small>
                  </div>
                </article>
              ))}
            </>
          )}

          {["owner", "moderator"].includes(selected.circle.role || "") && (
            <div>
              {selected.circle.role === "owner" && <form onSubmit={inviteConnection}>
                <h3>Invite a Connect connection</h3>
                <p>Enter the exact username of someone already connected with you in Connect.</p>
                <div className="module-inline-fields">
                  <input aria-label="Connected member username" placeholder="BLIN9 username" value={inviteUsername} onChange={(event) => setInviteUsername(event.target.value)} minLength={3} maxLength={30} required />
                  <button disabled={busy}>Send invitation</button>
                </div>
              </form>}
              <h3>Manage members</h3>
              {selected.members.length === 0 ? <p>No members found.</p> : selected.members.map((member) => (
                <article className="module-list-item" key={member.user_id}>
                  <div>
                    <strong>{member.display_name || "BLIN9 member"}</strong>
                    <p>{member.role} · {member.status}</p>
                  </div>
                  {member.role !== "owner" && (selected.circle.role === "owner" || member.role !== "moderator") && (
                    <div className="module-toolbar">
                      {member.status === "pending" && (
                        <button type="button" disabled={busy} onClick={() => void manageMember(member.user_id, "approve")}>Approve</button>
                      )}
                      {member.status !== "banned" && (
                        <button type="button" className="module-chip" disabled={busy} onClick={() => void manageMember(member.user_id, "ban")}>Block</button>
                      )}
                      <button type="button" className="module-chip" disabled={busy} onClick={() => void manageMember(member.user_id, "remove")}>Remove</button>
                      {selected.circle.role === "owner" && member.status === "active" && (
                        <button type="button" className="module-chip" disabled={busy} onClick={() => void manageMember(member.user_id, member.role === "moderator" ? "removeModerator" : "promoteModerator")}>
                          {member.role === "moderator" ? "Remove moderator" : "Make moderator"}
                        </button>
                      )}
                    </div>
                  )}
                </article>
              ))}
            </div>
          )}
        </section>
      )}

      {error && <p role="alert">{error}</p>}
      {message && <p role="status">{message}</p>}
    </main>
  );
}
