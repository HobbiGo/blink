"use client";

import { FormEvent, useState } from "react";

type Member = {
  id: string;
  user_id: number;
  role: "owner" | "admin" | "member";
  membership_status: "active" | "invited" | "suspended";
  name: string | null;
  email: string | null;
  invited_by_name: string | null;
};

type Props = {
  companyId: string;
  companyName: string;
  currentRole: string;
};

const fieldClass =
  "min-w-0 rounded-lg border border-white/10 bg-[#091525] px-3 py-2.5 text-xs text-white outline-none focus:border-blue-500";

export default function CompanyMembersPanel({
  companyId,
  companyName,
  currentRole,
}: Props) {
  const [open, setOpen] = useState(false);
  const [members, setMembers] = useState<Member[]>([]);
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<"admin" | "member">("member");
  const [loading, setLoading] = useState(false);
  const [busyId, setBusyId] = useState("");
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const canManage = currentRole === "owner" || currentRole === "admin";

  async function loadMembers() {
    setLoading(true);
    setError("");
    try {
      const response = await fetch(
        `/api/companies/${encodeURIComponent(companyId)}/members`,
        { credentials: "same-origin", cache: "no-store" }
      );
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Unable to load members.");
      setMembers(Array.isArray(data.members) ? data.members : []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to load members.");
    } finally {
      setLoading(false);
    }
  }

  async function toggle() {
    const next = !open;
    setOpen(next);
    if (next && members.length === 0) await loadMembers();
  }

  async function invite(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusyId("invite");
    setError("");
    setMessage("");
    try {
      const response = await fetch(
        `/api/companies/${encodeURIComponent(companyId)}/members`,
        {
          method: "POST",
          credentials: "same-origin",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ email, role }),
        }
      );
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Unable to send invitation.");
      setEmail("");
      setMessage("Invitation sent to the selected BLINK account.");
      await loadMembers();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to send invitation.");
    } finally {
      setBusyId("");
    }
  }

  async function updateMember(member: Member, nextRole: "admin" | "member") {
    setBusyId(member.id);
    setError("");
    setMessage("");
    try {
      const response = await fetch(
        `/api/companies/${encodeURIComponent(companyId)}/members`,
        {
          method: "PATCH",
          credentials: "same-origin",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ membershipId: member.id, role: nextRole }),
        }
      );
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Unable to update member.");
      setMessage("Member role updated.");
      await loadMembers();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to update member.");
    } finally {
      setBusyId("");
    }
  }

  async function removeMember(member: Member) {
    if (!window.confirm(`Remove ${member.name || member.email || "this member"} from ${companyName}?`)) return;
    setBusyId(member.id);
    setError("");
    setMessage("");
    try {
      const response = await fetch(
        `/api/companies/${encodeURIComponent(companyId)}/members`,
        {
          method: "DELETE",
          credentials: "same-origin",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ membershipId: member.id }),
        }
      );
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Unable to remove member.");
      setMessage("Member or pending invitation removed.");
      await loadMembers();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to remove member.");
    } finally {
      setBusyId("");
    }
  }

  if (!canManage) return null;

  return (
    <div className="mt-4 border-t border-white/10 pt-4">
      <button
        type="button"
        onClick={() => void toggle()}
        className="flex w-full items-center justify-between rounded-lg border border-white/10 px-3 py-3 text-left text-xs font-semibold text-blue-200 hover:bg-white/[0.04]"
        aria-expanded={open}
      >
        <span>Manage members · {members.length || "View"}</span>
        <span>{open ? "−" : "+"}</span>
      </button>

      {open && (
        <div className="mt-3 space-y-3">
          <form onSubmit={invite} className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_130px_auto]">
            <input
              className={fieldClass}
              type="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              placeholder="Existing BLINK account email"
              aria-label="Member email"
              required
            />
            <select
              className={fieldClass}
              value={role}
              onChange={(event) => setRole(event.target.value as "admin" | "member")}
              aria-label="Invitation role"
            >
              {currentRole === "owner" && <option value="admin">Admin</option>}
              <option value="member">Member</option>
            </select>
            <button
              type="submit"
              disabled={busyId === "invite"}
              className="rounded-lg bg-blue-600 px-4 py-2.5 text-xs font-bold text-white disabled:opacity-50"
            >
              {busyId === "invite" ? "Sending…" : "Invite"}
            </button>
          </form>

          {loading ? (
            <p className="text-xs text-slate-500">Loading members…</p>
          ) : members.length === 0 ? (
            <p className="text-xs text-slate-500">No members or invitations yet.</p>
          ) : (
            <div className="space-y-2">
              {members.map((member) => (
                <div key={member.id} className="flex flex-col gap-2 rounded-lg border border-white/[0.07] bg-black/10 p-3 sm:flex-row sm:items-center sm:justify-between">
                  <div className="min-w-0">
                    <p className="truncate text-xs font-semibold text-slate-200">
                      {member.name || member.email || `User ${member.user_id}`}
                    </p>
                    <p className="truncate text-[10px] text-slate-500">
                      {member.email || "No email"} · {member.membership_status}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-md bg-white/5 px-2 py-1 text-[10px] capitalize text-slate-300">{member.role}</span>
                    {member.role !== "owner" && (
                      <>
                        {currentRole === "owner" && member.membership_status === "active" && (
                          <select
                            className={fieldClass}
                            aria-label={`Role for ${member.name || member.email || "member"}`}
                            value={member.role}
                            disabled={busyId === member.id}
                            onChange={(event) => void updateMember(member, event.target.value as "admin" | "member")}
                          >
                            <option value="member">Member</option>
                            <option value="admin">Admin</option>
                          </select>
                        )}
                        <button
                          type="button"
                          disabled={busyId === member.id}
                          onClick={() => void removeMember(member)}
                          className="rounded-md border border-rose-400/20 px-2.5 py-1.5 text-[10px] text-rose-300 hover:bg-rose-500/10 disabled:opacity-50"
                        >
                          Remove
                        </button>
                      </>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}

          {message && <p role="status" className="text-xs text-emerald-300">{message}</p>}
          {error && <p role="alert" className="text-xs text-rose-300">{error}</p>}
        </div>
      )}
    </div>
  );
}
