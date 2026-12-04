
"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import Image from "next/image";
import { useParams } from "next/navigation";

type Member = {
  id: string;
  user_id: number;
  role: "owner" | "admin" | "member";
  membership_status: "active" | "invited" | "suspended";
  joined_at: string | null;
  created_at: string;
  name: string | null;
  email: string | null;
  image: string | null;
  invited_by_name: string | null;
};

type Company = {
  id: string;
  company_name: string;
  slug: string;
};

export default function CompanyMembersPage() {
  const params = useParams<{ id: string }>();
  const companyId = params.id;

  const [company, setCompany] = useState<Company | null>(null);
  const [members, setMembers] = useState<Member[]>([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<"admin" | "member">("member");
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const activeMembers = members.filter(
    (member) => member.membership_status === "active"
  );

  const invitedMembers = members.filter(
    (member) => member.membership_status === "invited"
  );

  const loadData = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const [companyResponse, membersResponse] = await Promise.all([
        fetch(`/api/companies/${companyId}`, {
          cache: "no-store",
        }),
        fetch(`/api/companies/${companyId}/members`, {
          cache: "no-store",
        }),
      ]);

      const companyData = await companyResponse.json();
      const membersData = await membersResponse.json();

      if (!companyResponse.ok || !companyData.success) {
        throw new Error(
          companyData.message || "Unable to load company."
        );
      }

      if (!membersResponse.ok || !membersData.success) {
        throw new Error(
          membersData.message || "Unable to load members."
        );
      }

      setCompany(companyData.company);
      setMembers(membersData.members || []);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Something went wrong."
      );
    } finally {
      setLoading(false);
    }
  }, [companyId]);

  useEffect(() => {
    if (companyId) {
      loadData();
    }
  }, [companyId, loadData]);

  async function inviteMember(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    setError("");
    setMessage("");

    const normalizedEmail = email.trim().toLowerCase();

    if (!normalizedEmail) {
      setError("Please enter the member email address.");
      return;
    }

    setSubmitting(true);

    try {
      const response = await fetch(
        `/api/companies/${companyId}/members`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            email: normalizedEmail,
            role,
          }),
        }
      );

      const data = await response.json();

      if (!response.ok || !data.success) {
        throw new Error(
          data.message || "Unable to send invitation."
        );
      }

      setEmail("");
      setRole("member");
      setMessage(
        data.message || "Invitation sent successfully."
      );

      await loadData();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Something went wrong."
      );
    } finally {
      setSubmitting(false);
    }
  }

  if (loading) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-[#07111f] px-4 text-white">
        <div className="text-center">
          <div className="mx-auto h-8 w-8 animate-spin rounded-full border-2 border-slate-600 border-t-cyan-400" />
          <p className="mt-4 text-sm text-slate-400">
            Loading company members...
          </p>
        </div>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-[#07111f] px-4 py-8 text-white sm:px-6">
      <div className="mx-auto max-w-6xl">

        <div className="mb-8 flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-5">
          <Link href="/dashboard" className="text-xl font-black tracking-tight text-white">BLIN9<span className="text-blue-400">.</span></Link>
          <nav className="flex flex-wrap items-center gap-3 text-xs sm:gap-4 sm:text-sm" aria-label="Workspace navigation">
            <Link href="/dashboard" className="text-slate-400 transition hover:text-white">Dashboard</Link>
            <Link href="/feed" className="text-slate-400 transition hover:text-white">Feed</Link>
            <Link href="/account" className="text-slate-400 transition hover:text-white">Personal</Link>
            <Link href="/companies" className="text-slate-300 transition hover:text-white">Companies</Link>
            <Link href="/invitations" className="text-slate-400 transition hover:text-white">Invitations</Link>
          </nav>
        </div>
        <div className="mb-8 flex flex-wrap items-center justify-between gap-3">
          <Link href={`/companies/${companyId}`} className="text-sm text-blue-400 transition hover:text-blue-300">← Back to Company Profile</Link>
          <Link href="/companies" className="rounded-lg border border-white/10 px-4 py-2 text-sm text-slate-300 transition hover:bg-white/5">My Companies</Link>
        </div>

        <div className="mb-8">
          <p className="text-xs font-semibold uppercase tracking-[0.25em] text-cyan-400">
            BLIN9 COMPANY MANAGEMENT
          </p>

          <h1 className="mt-3 text-3xl font-bold sm:text-4xl">
            Manage Members
          </h1>

          <p className="mt-2 text-slate-400">
            {company?.company_name || "Company"} · Manage your
            organization membership and invitations.
          </p>
        </div>

        {error && (
          <div
            role="alert"
            className="mb-5 rounded-xl border border-red-500/30 bg-red-500/10 p-4 text-sm text-red-300"
          >
            {error}
          </div>
        )}

        {message && (
          <div
            role="status"
            className="mb-5 rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-4 text-sm text-emerald-300"
          >
            {message}
          </div>
        )}

        <div className="mb-8 grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div className="rounded-2xl border border-white/10 bg-[#0c1929] p-5">
            <p className="text-sm text-slate-400">Total Records</p>
            <p className="mt-2 text-3xl font-bold">
              {members.length}
            </p>
          </div>

          <div className="rounded-2xl border border-white/10 bg-[#0c1929] p-5">
            <p className="text-sm text-slate-400">Active Members</p>
            <p className="mt-2 text-3xl font-bold text-emerald-400">
              {activeMembers.length}
            </p>
          </div>

          <div className="rounded-2xl border border-white/10 bg-[#0c1929] p-5">
            <p className="text-sm text-slate-400">
              Pending Invitations
            </p>
            <p className="mt-2 text-3xl font-bold text-amber-400">
              {invitedMembers.length}
            </p>
          </div>
        </div>

        <section className="mb-8 rounded-2xl border border-white/10 bg-[#0c1929] p-5 sm:p-7">
          <div className="mb-6">
            <p className="text-xs font-semibold uppercase tracking-wider text-cyan-400">
              TEAM EXPANSION
            </p>

            <h2 className="mt-2 text-xl font-semibold">
              Invite a New Member
            </h2>

            <p className="mt-2 text-sm leading-6 text-slate-400">
              Invite an existing BLIN9 user using their registered
              email address.
            </p>
          </div>

          <form
            onSubmit={inviteMember}
            className="grid grid-cols-1 gap-4 md:grid-cols-[1fr_190px_auto]"
          >
            <div>
              <label
                htmlFor="member-email"
                className="mb-2 block text-sm font-medium text-slate-300"
              >
                Member Email
              </label>

              <input
                id="member-email"
                type="email"
                required
                maxLength={254}
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                placeholder="member@example.com"
                className="w-full rounded-xl border border-white/10 bg-[#07111f] px-4 py-3 text-sm text-white outline-none transition placeholder:text-slate-600 focus:border-blue-500"
              />
            </div>

            <div>
              <label
                htmlFor="member-role"
                className="mb-2 block text-sm font-medium text-slate-300"
              >
                Assign Role
              </label>

              <select
                id="member-role"
                value={role}
                onChange={(event) =>
                  setRole(event.target.value as "admin" | "member")
                }
                className="w-full rounded-xl border border-white/10 bg-[#07111f] px-4 py-3 text-sm text-white outline-none focus:border-blue-500"
              >
                <option value="member">Member</option>
                <option value="admin">Admin</option>
              </select>
            </div>

            <div className="flex items-end">
              <button
                type="submit"
                disabled={submitting}
                className="w-full rounded-xl bg-blue-600 px-6 py-3 text-sm font-semibold text-white transition hover:bg-blue-500 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {submitting ? "Sending..." : "Send Invite"}
              </button>
            </div>
          </form>

          <p className="mt-4 text-xs leading-5 text-slate-500">
            Invitations can only be sent to registered BLIN9 accounts.
            The recipient must accept the invitation before becoming
            an active member.
          </p>
        </section>

        <section className="overflow-hidden rounded-2xl border border-white/10 bg-[#0c1929]">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 p-5 sm:px-7">
            <div>
              <h2 className="text-xl font-semibold">
                Company Members
              </h2>
              <p className="mt-1 text-sm text-slate-400">
                Membership records and invitation status
              </p>
            </div>

            <button
              type="button"
              onClick={loadData}
              disabled={loading}
              className="rounded-lg border border-white/10 px-4 py-2 text-sm text-slate-300 transition hover:bg-white/5 disabled:opacity-50"
            >
              Refresh
            </button>
          </div>

          {members.length === 0 ? (
            <div className="p-10 text-center">
              <div className="text-4xl">♙</div>
              <h3 className="mt-4 font-semibold">
                No members found
              </h3>
              <p className="mt-2 text-sm text-slate-400">
                Company membership records will appear here.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[720px] text-left text-sm">
                <thead className="bg-white/[0.03] text-xs uppercase tracking-wider text-slate-500">
                  <tr>
                    <th className="px-6 py-4 font-medium">Member</th>
                    <th className="px-6 py-4 font-medium">Role</th>
                    <th className="px-6 py-4 font-medium">Status</th>
                    <th className="px-6 py-4 font-medium">Joined</th>
                  </tr>
                </thead>

                <tbody className="divide-y divide-white/5">
                  {members.map((member) => (
                    <tr
                      key={member.id}
                      className="transition hover:bg-white/[0.02]"
                    >
                      <td className="px-6 py-4">
                        <div className="flex items-center gap-3">
                          <div className="relative flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-full bg-[#1b3048] font-semibold text-cyan-300">
                            {member.image ? (
                              <Image
                                src={member.image}
                                alt=""
                                fill
                                sizes="40px"
                                className="object-cover"
                                unoptimized
                              />
                            ) : (
                              (member.name || member.email || "?")
                                .charAt(0)
                                .toUpperCase()
                            )}
                          </div>

                          <div className="min-w-0">
                            <p className="font-medium text-white">
                              {member.name || "BLIN9 User"}
                            </p>
                            <p className="mt-1 text-xs text-slate-500">
                              {member.email || "Email unavailable"}
                            </p>
                          </div>
                        </div>
                      </td>

                      <td className="px-6 py-4">
                        <span className="capitalize text-slate-300">
                          {member.role}
                        </span>
                      </td>

                      <td className="px-6 py-4">
                        <span
                          className={`inline-flex rounded-full px-3 py-1 text-xs font-medium ${
                            member.membership_status === "active"
                              ? "bg-emerald-500/10 text-emerald-300"
                              : member.membership_status === "invited"
                                ? "bg-amber-500/10 text-amber-300"
                                : "bg-red-500/10 text-red-300"
                          }`}
                        >
                          {member.membership_status}
                        </span>
                      </td>

                      <td className="px-6 py-4 text-xs text-slate-400">
                        {member.joined_at
                          ? new Date(member.joined_at).toLocaleDateString()
                          : "Not joined yet"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <section className="mt-8 rounded-2xl border border-white/10 bg-[#0c1929] p-5 sm:p-7">
          <h2 className="text-lg font-semibold">
            Membership Roles
          </h2>

          <div className="mt-5 grid grid-cols-1 gap-5 md:grid-cols-3">
            <div>
              <p className="font-semibold text-cyan-300">Owner</p>
              <p className="mt-2 text-sm leading-6 text-slate-400">
                Company owner with full company management authority.
              </p>
            </div>

            <div>
              <p className="font-semibold text-blue-300">Admin</p>
              <p className="mt-2 text-sm leading-6 text-slate-400">
                Administrative role with permitted company management
                access.
              </p>
            </div>

            <div>
              <p className="font-semibold text-slate-200">Member</p>
              <p className="mt-2 text-sm leading-6 text-slate-400">
                Standard company membership and access to permitted
                company features.
              </p>
            </div>
          </div>
        </section>

        <div className="mt-8 border-t border-white/10 pt-5">
          <p className="text-xs text-slate-500">
            BLIN9 · Company Membership Management
          </p>
        </div>
      </div>
    </main>
  );
}
