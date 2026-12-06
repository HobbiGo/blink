import Link from "next/link";
import { auth } from "@/lib/auth";
import { db } from "@/lib/db";
import PublicIdentityActions from "@/app/identity/PublicIdentityActions";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Props = { params: Promise<{ publicId: string }> };

export default async function PublicIdentityPage({ params }: Props) {
  const { publicId: raw } = await params;
  const publicId = raw.trim().toUpperCase();
  const session = await auth();
  const viewerId = Number(session?.user?.id);
  const signedIn = Number.isSafeInteger(viewerId) && viewerId > 0;

  if (/^BLIN9-P-[A-F0-9]{12}$/.test(publicId)) {
    const result = await db.query(
      `SELECT p.public_id,p.user_id,p.full_name,p.username,p.avatar_url,p.headline,p.bio,p.city,p.country,p.visibility,
       CASE WHEN p.user_id=$2 THEN TRUE WHEN p.visibility='public' THEN TRUE
         WHEN p.visibility='connections' AND EXISTS (
           SELECT 1 FROM user_connections uc WHERE uc.status='accepted'
           AND ((uc.requester_id=p.user_id AND uc.recipient_id=$2) OR (uc.recipient_id=p.user_id AND uc.requester_id=$2))
         ) THEN TRUE ELSE FALSE END AS can_view
       FROM personal_profiles p WHERE p.public_id=$1 LIMIT 1`,
      [publicId, signedIn ? viewerId : null],
    );
    const p = result.rows[0];
    if (!p || !p.can_view) return <Unavailable />;
    const name = p.full_name || (p.username ? `@${p.username}` : "BLIN9 Member");
    return (
      <main className="min-h-screen bg-[#07111f] px-5 py-10 text-white">
        <div className="mx-auto max-w-xl rounded-3xl border border-white/10 bg-[#0d1b2d] p-7">
          <Link href="/" className="text-xl font-black">BLIN9<span className="text-blue-400">.</span></Link>
          <p className="mt-8 text-xs font-semibold uppercase tracking-[0.2em] text-cyan-400">Personal identity</p>
          <h1 className="mt-2 text-3xl font-bold">{name}</h1>
          {p.username && <p className="mt-1 text-slate-400">@{p.username}</p>}
          <p className="mt-4 rounded-lg border border-white/10 bg-[#07111f] p-3 font-mono text-sm text-blue-200">{p.public_id}</p>
          {p.headline && <p className="mt-5 text-slate-200">{p.headline}</p>}
          {p.bio && <p className="mt-3 whitespace-pre-wrap text-sm leading-6 text-slate-400">{p.bio}</p>}
          {signedIn && Number(p.user_id) !== viewerId && <PublicIdentityActions publicId={p.public_id} type="personal" />}
          {!signedIn && <Link href="/signin" className="mt-5 inline-block rounded-xl bg-blue-600 px-5 py-3 text-sm font-semibold">Sign in to connect</Link>}
          {p.username && <Link href={`/u/${encodeURIComponent(p.username)}`} className="mt-5 block text-sm text-cyan-300 hover:text-white">View full profile →</Link>}
        </div>
      </main>
    );
  }

  if (/^BLIN9-C-[A-F0-9]{12}$/.test(publicId)) {
    const result = await db.query(
      `SELECT public_id,company_name,logo_url,description,industry,city,country,website,verification_status
       FROM companies WHERE public_id=$1 AND status='active' LIMIT 1`,
      [publicId],
    );
    const c = result.rows[0];
    if (!c) return <Unavailable />;
    return (
      <main className="min-h-screen bg-[#07111f] px-5 py-10 text-white">
        <div className="mx-auto max-w-xl rounded-3xl border border-white/10 bg-[#0d1b2d] p-7">
          <Link href="/" className="text-xl font-black">BLIN9<span className="text-blue-400">.</span></Link>
          <p className="mt-8 text-xs font-semibold uppercase tracking-[0.2em] text-cyan-400">Company identity</p>
          <h1 className="mt-2 text-3xl font-bold">{c.company_name}</h1>
          <p className="mt-4 rounded-lg border border-white/10 bg-[#07111f] p-3 font-mono text-sm text-blue-200">{c.public_id}</p>
          {c.industry && <p className="mt-5 text-slate-300">{c.industry}</p>}
          {c.description && <p className="mt-3 whitespace-pre-wrap text-sm leading-6 text-slate-400">{c.description}</p>}
          {[c.city,c.country].filter(Boolean).length > 0 && <p className="mt-4 text-sm text-slate-400">{[c.city,c.country].filter(Boolean).join(", ")}</p>}
          {signedIn && <PublicIdentityActions publicId={c.public_id} type="company" />}
          {!signedIn && <Link href="/signin" className="mt-5 inline-block rounded-xl bg-blue-600 px-5 py-3 text-sm font-semibold">Sign in to connect</Link>}
        </div>
      </main>
    );
  }

  return <Unavailable />;
}

function Unavailable() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-[#07111f] px-5 text-white">
      <div className="max-w-md rounded-2xl border border-white/10 bg-[#0d1b2d] p-7 text-center">
        <h1 className="text-xl font-bold">BLIN9 identity unavailable</h1>
        <p className="mt-3 text-sm text-slate-400">This identity may be private, invalid, or no longer active.</p>
        <Link href="/" className="mt-6 inline-block text-cyan-300">Return to BLIN9</Link>
      </div>
    </main>
  );
}
