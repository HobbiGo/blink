import Link from "next/link";
import { notFound } from "next/navigation";

const modules = {
  market: {
    name: "BLINK Market", category: "TRADE", icon: "◇",
    description: "Discover products, connect with buyers and suppliers, and prepare product enquiries and requests for quotation.",
    purpose: "The commerce layer for product discovery, supplier relationships, product samples, and RFQ workflows.",
    status: "Foundation available · Commerce workflows in development",
    connections: [
      { label: "Company Directory", href: "/companies", detail: "Explore company profiles and business identities." },
      { label: "BLINK Feed", href: "/feed", detail: "Follow business updates and product announcements." },
    ],
  },
  connect: {
    name: "BLINK Connect", category: "NETWORK", icon: "⌘",
    description: "Build meaningful professional and business relationships around the world.",
    purpose: "The relationship layer connecting member profiles, company identities, invitations, and professional networks.",
    status: "Member profiles and invitations available · Network discovery in development",
    connections: [
      { label: "Member Invitations", href: "/invitations", detail: "Review and manage invitations." },
      { label: "Company Directory", href: "/companies", detail: "Discover businesses and their members." },
      { label: "Personal Account", href: "/account", detail: "Manage your professional identity." },
    ],
  },
  circle: {
    name: "BLINK Circle", category: "COMMUNITY", icon: "◎",
    description: "Join communities, share knowledge, and grow together.",
    purpose: "The community layer for interest-based groups, professional discussions, and shared learning.",
    status: "Community experience in development",
    connections: [
      { label: "BLINK Feed", href: "/feed", detail: "Share and discover public business discussions." },
      { label: "Member Invitations", href: "/invitations", detail: "Manage existing member invitations." },
    ],
  },
  hub: {
    name: "BLINK Hub", category: "COLLABORATE", icon: "▦",
    description: "Collaborate, exchange knowledge, and develop new ideas.",
    purpose: "A shared workspace for business resources, collaboration, projects, and knowledge exchange.",
    status: "Workspace foundation in development",
    connections: [
      { label: "Company Directory", href: "/companies", detail: "Open company profiles and member areas." },
      { label: "BLINK Feed", href: "/feed", detail: "Share updates and knowledge with the network." },
    ],
  },
  chat: {
    name: "BLINK Chat", category: "COMMUNICATE", icon: "◌",
    description: "Connect and communicate with people and businesses worldwide.",
    purpose: "The messaging layer for member and company conversations across BLINK.",
    status: "Messaging service in development · No live chat enabled yet",
    connections: [
      { label: "Member Invitations", href: "/invitations", detail: "Connect with members through invitations." },
      { label: "Company Directory", href: "/companies", detail: "Find business profiles to connect with." },
    ],
  },
  meet: {
    name: "BLINK Meet", category: "MEET", icon: "◉",
    description: "Meet online with business contacts and teams.",
    purpose: "The meeting layer for scheduled business calls and video meetings.",
    status: "Meeting rooms and video controls in development",
    connections: [
      { label: "Member Invitations", href: "/invitations", detail: "Connect with participants before a meeting." },
      { label: "Company Directory", href: "/companies", detail: "Find business contacts and teams." },
    ],
  },
  ads: {
    name: "BLINK Ads", category: "GROW", icon: "✧",
    description: "Promote products, services, and business opportunities globally.",
    purpose: "The promotion layer for campaign creation, scheduling, duration management, and performance reporting.",
    status: "Campaign manager in development · No paid campaigns active",
    connections: [
      { label: "Company Directory", href: "/companies", detail: "Manage your business identity." },
      { label: "BLINK Feed", href: "/feed", detail: "Explore the current publishing experience." },
    ],
  },
  logistics: {
    name: "BLINK Logistics", category: "DELIVER", icon: "⇢",
    description: "Connect with logistics services and shipment solutions.",
    purpose: "The delivery layer connecting orders, suppliers, carriers, shipment tracking, and logistics partners.",
    status: "Logistics integrations in development",
    connections: [
      { label: "BLINK Market", href: "/modules/market", detail: "Start with product and supplier workflows." },
      { label: "Company Directory", href: "/companies", detail: "Discover business and logistics partners." },
    ],
  },
  finance: {
    name: "BLINK Finance", category: "FINANCE", icon: "▤",
    description: "Manage billing, payments, transactions, and financial records.",
    purpose: "The financial layer for billing, payment-provider integrations, transaction records, and account activity.",
    status: "Payment integrations in development · No money movement enabled",
    connections: [
      { label: "Personal Account", href: "/account", detail: "Review your account identity and details." },
      { label: "Company Directory", href: "/companies", detail: "Open business identity and member information." },
    ],
  },
} as const;

const moduleNavigation = [
  { slug: "feed", name: "BLINK Feed", icon: "◈", href: "/feed" },
  { slug: "market", name: "BLINK Market", icon: "◇", href: "/modules/market" },
  { slug: "connect", name: "BLINK Connect", icon: "⌘", href: "/modules/connect" },
  { slug: "circle", name: "BLINK Circle", icon: "◎", href: "/modules/circle" },
  { slug: "hub", name: "BLINK Hub", icon: "▦", href: "/modules/hub" },
  { slug: "chat", name: "BLINK Chat", icon: "◌", href: "/modules/chat" },
  { slug: "meet", name: "BLINK Meet", icon: "◉", href: "/modules/meet" },
  { slug: "ads", name: "BLINK Ads", icon: "✧", href: "/modules/ads" },
  { slug: "logistics", name: "BLINK Logistics", icon: "⇢", href: "/modules/logistics" },
  { slug: "finance", name: "BLINK Finance", icon: "▤", href: "/modules/finance" },
];

type ModuleSlug = keyof typeof modules;

export function generateStaticParams() {
  return Object.keys(modules).map((slug) => ({ slug }));
}

export default async function ModulePage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  if (!(slug in modules)) notFound();

  const moduleData = modules[slug as ModuleSlug];

  return (
    <main className="min-h-screen bg-[#070b14] text-[#f5f8ff]">
      <header className="sticky top-0 z-40 border-b border-white/10 bg-[#070b14]/90 backdrop-blur-xl">
        <div className="mx-auto flex max-w-[1500px] items-center justify-between gap-4 px-4 py-3 md:px-7">
          <Link href="/" className="flex shrink-0 items-center gap-2 text-xl font-black tracking-tight">
            <span className="grid h-9 w-9 place-items-center rounded-xl border border-blue-400/40 bg-blue-500/10 text-xl text-blue-300">◇</span>
            BLINK<span className="text-blue-400">.</span>
          </Link>
          <nav className="flex flex-wrap items-center justify-end gap-2 text-xs font-semibold sm:text-sm">
            <Link href="/feed" className="rounded-xl border border-blue-400/20 bg-blue-500/10 px-3 py-2 text-blue-200">Feed</Link>
            <Link href="/dashboard" className="rounded-xl border border-white/10 px-3 py-2 text-slate-300 hover:border-blue-400/40">Dashboard</Link>
            <Link href="/account" className="rounded-xl border border-white/10 px-3 py-2 text-slate-300 hover:border-blue-400/40">My Account</Link>
          </nav>
        </div>
      </header>

      <div className="mx-auto grid max-w-[1500px] gap-6 px-4 py-5 md:px-7 md:py-8 lg:grid-cols-[245px_minmax(0,1fr)]">
        <aside className="min-w-0">
          <div className="rounded-2xl border border-white/10 bg-[#0c1422] p-3 lg:sticky lg:top-24">
            <p className="px-3 pb-3 pt-2 text-[10px] font-extrabold tracking-[0.22em] text-slate-500">BLINK ECOSYSTEM</p>
            <nav className="flex gap-2 overflow-x-auto pb-1 lg:flex-col lg:overflow-visible">
              {moduleNavigation.map((item) => {
                const active = item.slug === slug;
                return (
                  <Link key={item.slug} href={item.href} aria-current={active ? "page" : undefined}
                    className={`flex shrink-0 items-center gap-3 rounded-xl border px-3 py-3 text-xs font-semibold transition lg:w-full lg:text-sm ${active ? "border-blue-400/30 bg-blue-500/10 text-blue-200" : "border-transparent text-slate-400 hover:border-white/10 hover:bg-white/[0.04] hover:text-white"}`}>
                    <span className="grid h-7 w-7 place-items-center rounded-lg bg-white/[0.05] text-base">{item.icon}</span>
                    {item.name}
                    {active && <span className="ml-auto hidden text-blue-300 lg:inline">●</span>}
                  </Link>
                );
              })}
            </nav>
            <div className="mt-4 hidden rounded-xl border border-blue-400/15 bg-blue-500/[0.06] p-4 lg:block">
              <p className="text-xs font-bold text-blue-200">One connected ecosystem</p>
              <p className="mt-2 text-xs leading-5 text-slate-400">Move between discovery, business relationships, collaboration, and commerce from one place.</p>
            </div>
          </div>
        </aside>

        <div className="min-w-0">
          <div className="mb-5 flex flex-wrap items-center gap-2 text-xs text-slate-500">
            <Link href="/" className="hover:text-white">Home</Link><span>/</span><span>Ecosystem</span><span>/</span><span className="text-slate-300">{moduleData.name}</span>
          </div>

          <section className="relative overflow-hidden rounded-3xl border border-blue-400/20 bg-gradient-to-br from-[#142b50] via-[#101c35] to-[#0d1422] p-6 sm:p-8 md:p-11">
            <div className="pointer-events-none absolute -right-20 -top-24 h-72 w-72 rounded-full bg-blue-500/15 blur-3xl" />
            <div className="relative">
              <p className="text-[10px] font-extrabold tracking-[0.3em] text-blue-300 sm:text-xs">{moduleData.category} · BLINK ECOSYSTEM</p>
              <div className="mt-6 grid h-14 w-14 place-items-center rounded-2xl border border-blue-300/30 bg-blue-400/10 text-3xl text-blue-200 sm:h-16 sm:w-16">{moduleData.icon}</div>
              <h1 className="mt-5 text-3xl font-black tracking-tight sm:text-4xl md:text-5xl">{moduleData.name}<span className="text-blue-400">.</span></h1>
              <p className="mt-4 max-w-2xl text-sm leading-7 text-slate-300 sm:text-base">{moduleData.description}</p>
              <div className="mt-7 flex flex-wrap gap-3">
                <Link href={moduleData.connections[0].href} className="inline-flex min-h-11 items-center justify-center rounded-xl bg-blue-500 px-5 text-sm font-bold text-white shadow-lg shadow-blue-950/30 transition hover:bg-blue-400">Explore connected area <span className="ml-2">↗</span></Link>
                <Link href="/feed" className="inline-flex min-h-11 items-center justify-center rounded-xl border border-white/15 bg-white/[0.04] px-5 text-sm font-semibold text-slate-200 transition hover:border-blue-300/40">Open BLINK Feed</Link>
              </div>
            </div>
          </section>

          <section className="mt-5 grid gap-5 xl:grid-cols-[1.05fr_0.95fr]">
            <div className="rounded-2xl border border-white/10 bg-[#0c1422] p-5 sm:p-7">
              <p className="text-[10px] font-extrabold tracking-[0.24em] text-blue-300">MODULE OVERVIEW</p>
              <h2 className="mt-3 text-xl font-bold">How {moduleData.name} fits into BLINK</h2>
              <p className="mt-4 text-sm leading-7 text-slate-300">{moduleData.purpose}</p>
              <div className="mt-6 rounded-xl border border-amber-300/15 bg-amber-300/[0.05] p-4">
                <p className="text-[10px] font-extrabold tracking-[0.18em] text-amber-200">CURRENT AVAILABILITY</p>
                <p className="mt-2 text-sm leading-6 text-slate-300">{moduleData.status}</p>
              </div>
              <p className="mt-5 text-xs leading-6 text-slate-500">Only the connected areas shown here are currently linked to working BLINK routes. Unreleased tools and integrations are not presented as active.</p>
            </div>

            <div className="rounded-2xl border border-white/10 bg-[#0c1422] p-5 sm:p-7">
              <p className="text-[10px] font-extrabold tracking-[0.24em] text-blue-300">CONNECTED AREAS</p>
              <h2 className="mt-3 text-xl font-bold">Continue across BLINK</h2>
              <div className="mt-5 space-y-3">
                {moduleData.connections.map((item) => (
                  <Link key={item.href + item.label} href={item.href} className="group block rounded-xl border border-white/10 bg-white/[0.02] p-4 transition hover:border-blue-400/40 hover:bg-blue-400/[0.06]">
                    <span className="flex items-center justify-between gap-3 text-sm font-semibold text-white">{item.label}<span className="text-blue-300 transition group-hover:translate-x-1">↗</span></span>
                    <span className="mt-1 block text-xs leading-5 text-slate-400">{item.detail}</span>
                  </Link>
                ))}
              </div>
            </div>
          </section>

          <footer className="mt-8 flex flex-wrap items-center justify-between gap-3 border-t border-white/10 py-6 text-xs text-slate-500">
            <span>BLINK · Connect Beyond Boundaries</span>
            <Link href="/" className="text-blue-300 hover:text-white">Back to ecosystem</Link>
          </footer>
        </div>
      </div>
    </main>
  );
}
