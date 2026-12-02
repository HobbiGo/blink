
"use client";

import { useCallback, useEffect, useState } from "react";

type Invitation = {
  invitation_id: string;
  company_id: string;
  role: "admin" | "member" | "owner";
  membership_status: "invited";
  invited_at: string;
  company_name: string;
  company_slug: string;
  industry: string | null;
  logo_url: string | null;
  city: string | null;
  country: string | null;
  invited_by_name: string | null;
};

export default function InvitationsPage() {
  const [invitations, setInvitations] = useState<Invitation[]>([]);
  const [loading, setLoading] = useState(true);
  const [processingId, setProcessingId] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const loadInvitations = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const response = await fetch("/api/invitations", {
        method: "GET",
        cache: "no-store",
      });

      const data = await response.json();

      if (!response.ok || !data.success) {
        throw new Error(data.message || "Failed to load invitations.");
      }

      setInvitations(data.invitations || []);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Something went wrong."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadInvitations();
  }, [loadInvitations]);

  async function respond(
    invitationId: string,
    action: "accept" | "reject"
  ) {
    const confirmed = window.confirm(
      action === "accept"
        ? "Accept this company invitation?"
        : "Decline this company invitation?"
    );

    if (!confirmed) return;

    setProcessingId(invitationId);
    setError("");
    setMessage("");

    try {
      const response = await fetch("/api/invitations", {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          invitation_id: invitationId,
          action,
        }),
      });

      const data = await response.json();

      if (!response.ok || !data.success) {
        throw new Error(data.message || "Unable to process invitation.");
      }

      setMessage(
        action === "accept"
          ? "Invitation accepted successfully."
          : "Invitation declined."
      );

      await loadInvitations();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Something went wrong."
      );
    } finally {
      setProcessingId(null);
    }
  }

  return (
    <main className="min-h-screen bg-[#07111f] px-4 py-10 text-white sm:px-6">
      <div className="mx-auto max-w-4xl">
        <div className="mb-8">
          <a
            href="/"
            className="text-sm text-blue-400 hover:text-blue-300"
          >
            ← Back to BLINK
          </a>

          <p className="mt-7 text-xs font-semibold uppercase tracking-[0.25em] text-cyan-400">
            BLINK ACCOUNT
          </p>

          <h1 className="mt-2 text-3xl font-bold sm:text-4xl">
            Company Invitations
          </h1>

          <p className="mt-3 max-w-2xl text-sm leading-6 text-slate-400">
            Review invitations to join companies on BLINK.
            Accept an invitation to become an active company member.
          </p>
        </div>

        {message && (
          <div className="mb-5 rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-4 text-sm text-emerald-300">
            {message}
          </div>
        )}

        {error && (
          <div className="mb-5 rounded-xl border border-red-500/30 bg-red-500/10 p-4 text-sm text-red-300">
            {error}
          </div>
        )}

        <div className="mb-5 flex items-center justify-between gap-3">
          <h2 className="text-lg font-semibold">
            Received Invitations
          </h2>

          <button
            onClick={loadInvitations}
            disabled={loading}
            className="rounded-lg border border-white/10 px-4 py-2 text-sm text-slate-300 transition hover:bg-white/5 disabled:opacity-50"
          >
            Refresh
          </button>
        </div>

        {loading ? (
          <div className="rounded-2xl border border-white/10 bg-[#0c1929] p-8 text-center text-slate-400">
            Loading invitations...
          </div>
        ) : invitations.length === 0 ? (
          <div className="rounded-2xl border border-white/10 bg-[#0c1929] p-10 text-center">
            <div className="text-4xl">✉</div>
            <h3 className="mt-4 text-lg font-semibold">
              No pending invitations
            </h3>
            <p className="mt-2 text-sm text-slate-400">
              Company invitations sent to your BLINK account
              will appear here.
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            {invitations.map((invitation) => (
              <article
                key={invitation.invitation_id}
                className="rounded-2xl border border-white/10 bg-[#0c1929] p-5 sm:p-6"
              >
                <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex min-w-0 items-start gap-4">
                    <div className="flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-white/10 bg-[#14243a] text-xl font-bold text-cyan-400">
                      {invitation.logo_url ? (
                        <img
                          src={invitation.logo_url}
                          alt={`${invitation.company_name} logo`}
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        invitation.company_name
                          .charAt(0)
                          .toUpperCase()
                      )}
                    </div>

                    <div className="min-w-0">
                      <h3 className="break-words text-lg font-semibold">
                        {invitation.company_name}
                      </h3>

                      <p className="mt-1 text-sm text-slate-400">
                        Invited by{" "}
                        {invitation.invited_by_name || "Company representative"}
                      </p>

                      <div className="mt-3 flex flex-wrap gap-2 text-xs">
                        <span className="rounded-full bg-blue-500/10 px-3 py-1 text-blue-300">
                          Role: {invitation.role}
                        </span>

                        {invitation.industry && (
                          <span className="rounded-full bg-white/5 px-3 py-1 text-slate-300">
                            {invitation.industry}
                          </span>
                        )}
                      </div>

                      {(invitation.city || invitation.country) && (
                        <p className="mt-2 text-xs text-slate-500">
                          {[invitation.city, invitation.country]
                            .filter(Boolean)
                            .join(", ")}
                        </p>
                      )}

                      <p className="mt-2 text-xs text-slate-500">
                        Received:{" "}
                        {new Date(invitation.invited_at).toLocaleDateString()}
                      </p>
                    </div>
                  </div>

                  <div className="flex shrink-0 gap-2 sm:flex-col">
                    <button
                      onClick={() =>
                        respond(invitation.invitation_id, "accept")
                      }
                      disabled={processingId !== null}
                      className="flex-1 rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-blue-500 disabled:opacity-50 sm:flex-none"
                    >
                      {processingId === invitation.invitation_id
                        ? "Processing..."
                        : "Accept"}
                    </button>

                    <button
                      onClick={() =>
                        respond(invitation.invitation_id, "reject")
                      }
                      disabled={processingId !== null}
                      className="flex-1 rounded-lg border border-white/10 px-5 py-2.5 text-sm font-semibold text-slate-300 transition hover:bg-white/5 disabled:opacity-50 sm:flex-none"
                    >
                      Decline
                    </button>
                  </div>
                </div>
              </article>
            ))}
          </div>
        )}
      </div>
    </main>
  );
}
