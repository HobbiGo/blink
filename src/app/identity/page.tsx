"use client";

import { useEffect, useState } from "react";
import Link from "next/link";

type PersonalIdentity = {
  public_id: string;
  full_name: string | null;
  username: string | null;
  avatar_url: string | null;
  visibility: string;
};
type CompanyIdentity = {
  public_id: string;
  company_name: string;
  logo_url: string | null;
  slug: string;
  role: string;
  membership_status: string;
};
type IdentityData = { personal: PersonalIdentity | null; companies: CompanyIdentity[] };

function QRCard({ publicId, title, subtitle }: { publicId: string; title: string; subtitle: string }) {
  const [origin, setOrigin] = useState("");
  useEffect(() => setOrigin(window.location.origin), []);
  const target = origin ? `${origin}/id/${encodeURIComponent(publicId)}` : "";
  const qr = target
    ? `https://api.qrserver.com/v1/create-qr-code/?size=220x220&margin=12&data=${encodeURIComponent(target)}`
    : "";
  return (
    <section className="rounded-2xl border border-white/10 bg-[#0d1b2d] p-5">
      <p className="text-xs font-semibold uppercase tracking-[0.2em] text-cyan-400">{subtitle}</p>
      <h2 className="mt-2 break-words text-lg font-bold text-white">{title}</h2>
      <p className="mt-2 break-all rounded-lg border border-white/10 bg-[#07111f] px-3 py-2 font-mono text-sm text-blue-200">{publicId}</p>
      <div className="mt-4 flex flex-col items-center gap-3 rounded-xl bg-white p-4">
        {qr ? <img src={qr} alt={`QR code for ${title}`} width="220" height="220" /> : <div className="h-[220px] w-[220px] animate-pulse bg-slate-100" />}
        <p className="text-xs text-slate-600">Scan to open this BLIN9 identity</p>
      </div>
      <button type="button" onClick={() => navigator.clipboard.writeText(publicId)} className="mt-4 w-full rounded-xl border border-white/10 px-4 py-2.5 text-sm font-semibold text-slate-200 hover:border-blue-400">Copy BLIN9 ID</button>
      {target && <a href={target} className="mt-2 block text-center text-sm text-cyan-300 hover:text-cyan-200">Open public link</a>}
    </section>
  );
}

export default function IdentityPage() {
  const [data, setData] = useState<IdentityData | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    fetch("/api/identity", { credentials: "same-origin", cache: "no-store" })
      .then(async response => {
        const payload = await response.json();
        if (!response.ok || !payload.success) throw new Error(payload.error || "Unable to load identities.");
        setData(payload);
      })
      .catch(err => setError(err instanceof Error ? err.message : "Unable to load identities."));
  }, []);

  return (
    <main className="min-h-screen bg-[#07111f] px-4 py-8 text-white sm:px-8">
      <div className="mx-auto max-w-5xl">
        <header className="mb-8 flex flex-wrap items-center justify-between gap-3">
          <Link href="/dashboard" className="text-sm text-cyan-300 hover:text-white">← Dashboard</Link>
          <span className="text-xl font-black">BLIN9<span className="text-blue-400">.</span></span>
        </header>
        <p className="text-xs font-semibold uppercase tracking-[0.25em] text-blue-400">Your public identity</p>
        <h1 className="mt-2 text-3xl font-bold">BLIN9 ID & QR</h1>
        <p className="mt-3 max-w-2xl text-sm leading-6 text-slate-400">Share your personal or company identity so people can find the correct BLIN9 profile. A scan does not automatically create a connection.</p>
        {error && <p role="alert" className="mt-6 rounded-xl border border-red-500/30 bg-red-500/10 p-4 text-sm text-red-300">{error}</p>}
        {!data && !error && <p className="mt-8 text-sm text-slate-400">Loading your BLIN9 identities…</p>}
        {data && (
          <div className="mt-8 grid gap-5 md:grid-cols-2">
            {data.personal && <QRCard publicId={data.personal.public_id} title={data.personal.full_name || (data.personal.username ? `@${data.personal.username}` : "Personal Account")} subtitle="Personal account" />}
            {data.companies.map(company => <QRCard key={company.public_id} publicId={company.public_id} title={company.company_name} subtitle={`Company account · ${company.role}`} />)}
            {!data.personal && data.companies.length === 0 && <p className="text-sm text-slate-400">No public identities are available yet. Complete your personal profile or create a company account first.</p>}
          </div>
        )}
      </div>
    </main>
  );
}
