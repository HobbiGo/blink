import Link from "next/link";
import { notFound } from "next/navigation";

export const dynamicParams = false;

const modules = {
  market: {
    name: "BLINK Market",
    category: "TRADE",
    icon: "◇",
    description: "Discover products, connect with buyers and suppliers, and prepare product enquiries and requests for quotation.",
    purpose: "A shared commerce workspace connecting company profiles, product discovery, supplier relationships, and future RFQ workflows.",
    connections: [
      { label: "Company Directory", href: "/companies", detail: "Explore company profiles and business identities." },
      { label: "BLINK Feed", href: "/feed", detail: "Follow business updates and product announcements." },
    ],
  },
  connect: {
    name: "BLINK Connect",
    category: "NETWORK",
    icon: "⌘",
    description: "Build meaningful professional and business relationships around the world.",
    purpose: "The relationship layer of BLINK, designed to connect member profiles, company identities, invitations, and professional networks.",
    connections: [
      { label: "Member Invitations", href: "/invitations", detail: "Review and manage invitations." },
      { label: "Company Directory", href: "/companies", detail: "Discover businesses and their members." },
      { label: "Personal Account", href: "/account", detail: "Manage your professional identity." },
    ],
  },
  circle: {
    name: "BLINK Circle",
    category: "COMMUNITY",
    icon: "◎",
    description: "Join communities, share knowledge, and grow together.",
    purpose: "The community layer for interest-based groups, professional discussions, and shared learning. Community creation and membership workflows are not yet available in this deployment.",
    connections: [
      { label: "BLINK Feed", href: "/feed", detail: "Share and discover public business discussions." },
      { label: "Member Invitations", href: "/invitations", detail: "Manage existing member invitations." },
    ],
  },
  hub: {
    name: "BLINK Hub",
    category: "COLLABORATE",
    icon: "▦",
    description: "Collaborate, exchange knowledge, and develop new ideas.",
    purpose: "A shared workspace concept for business resources, collaboration, projects, and knowledge exchange. Dedicated collaboration tools are still being developed.",
    connections: [
      { label: "Company Directory", href: "/companies", detail: "Open a company workspace and member area." },
      { label: "BLINK Feed", href: "/feed", detail: "Share updates and knowledge with the network." },
    ],
  },
  chat: {
    name: "BLINK Chat",
    category: "COMMUNICATE",
    icon: "◌",
    description: "Connect and communicate with people and businesses worldwide.",
    purpose: "The messaging layer planned to connect member and company conversations across BLINK. Real-time messaging is not enabled in this deployment yet.",
    connections: [
      { label: "Member Invitations", href: "/invitations", detail: "Start by connecting with members through invitations." },
      { label: "Company Directory", href: "/companies", detail: "Find business profiles to connect with." },
    ],
  },
  meet: {
    name: "BLINK Meet",
    category: "MEET",
    icon: "◉",
    description: "Meet online with business contacts and teams.",
    purpose: "The meeting layer planned for scheduled business calls and video meetings. Video rooms and meeting controls are not enabled in this deployment yet.",
    connections: [
      { label: "Member Invitations", href: "/invitations", detail: "Connect with participants before a meeting." },
      { label: "Company Directory", href: "/companies", detail: "Find business contacts and teams." },
    ],
  },
  ads: {
    name: "BLINK Ads",
    category: "GROW",
    icon: "✧",
    description: "Promote products, services, and business opportunities globally.",
    purpose: "The promotion layer planned for campaign creation, scheduling, duration management, and performance reporting. Paid campaign operations are not enabled yet.",
    connections: [
      { label: "Company Directory", href: "/companies", detail: "Company identity and business presence." },
      { label: "BLINK Feed", href: "/feed", detail: "Discover the current business publishing experience." },
    ],
  },
  logistics: {
    name: "BLINK Logistics",
    category: "DELIVER",
    icon: "⇢",
    description: "Connect with logistics services and shipment solutions.",
    purpose: "The delivery layer planned to connect orders, suppliers, carriers, shipment tracking, and logistics partners. Carrier integrations are not enabled yet.",
    connections: [
      { label: "BLINK Market", href: "/modules/market", detail: "The intended starting point for product and supplier workflows." },
      { label: "Company Directory", href: "/companies", detail: "Discover business and logistics partners." },
    ],
  },
  finance: {
    name: "BLINK Finance",
    category: "FINANCE",
    icon: "▤",
    description: "Manage billing, payments, transactions, and financial records.",
    purpose: "The financial layer planned to connect billing, payment-provider integrations, transaction records, and account activity. No payment or money-transfer actions are enabled here.",
    connections: [
      { label: "Personal Account", href: "/account", detail: "Review your account identity and details." },
      { label: "Company Directory", href: "/companies", detail: "Open business identity and member information." },
    ],
  },
} as const;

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
    <main className="min-h-screen bg-[#070b14] px-5 py-8 text-white md:px-10 md:py-12">
      <div className="mx-auto max-w-5xl">
        <header className="flex flex-wrap items-center justify-between gap-4 border-b border-white/10 pb-6">
          <Link href="/" className="text-2xl font-black tracking-tight">
            BLINK<span className="text-blue-400">.</span>
          </Link>
          <nav className="flex flex-wrap gap-3 text-sm text-slate-300">
            <Link href="/" className="rounded-lg border border-white/10 px-4 py-2 hover:border-blue-400/40">Home</Link>
            <Link href="/dashboard" className="rounded-lg border border-white/10 px-4 py-2 hover:border-blue-400/40">Dashboard</Link>
            <Link href="/feed" className="rounded-lg border border-white/10 px-4 py-2 hover:border-blue-400/40">Feed</Link>
          </nav>
        </header>

        <section className="relative mt-10 overflow-hidden rounded-3xl border border-blue-400/20 bg-gradient-to-br from-[#12264a] via-[#101c35] to-[#10131e] p-7 md:mt-14 md:p-12">
          <div className="pointer-events-none absolute -right-20 -top-24 h-72 w-72 rounded-full bg-blue-500/10 blur-3xl" />
          <div className="relative">
            <p className="text-xs font-bold tracking-[0.3em] text-blue-300">{moduleData.category} · BLINK ECOSYSTEM</p>
            <div className="mt-7 flex h-16 w-16 items-center justify-center rounded-2xl border border-blue-300/30 bg-blue-400/10 text-3xl text-blue-200">{moduleData.icon}</div>
            <h1 className="mt-6 text-3xl font-black md:text-5xl">{moduleData.name}</h1>
            <p className="mt-4 max-w-2xl text-base leading-7 text-slate-300">{moduleData.description}</p>
            <div className="mt-8 inline-flex items-center gap-2 rounded-full border border-amber-300/20 bg-amber-300/10 px-4 py-2 text-xs font-semibold text-amber-200">
              <span className="h-2 w-2 rounded-full bg-amber-300" />
              Module foundation · In development
            </div>
          </div>
        </section>

        <section className="mt-8 grid gap-6 md:grid-cols-[1.1fr_0.9fr]">
          <div className="rounded-2xl border border-white/10 bg-[#0d1422] p-6 md:p-8">
            <p className="text-xs font-bold tracking-[0.25em] text-blue-300">MODULE ROLE</p>
            <h2 className="mt-3 text-xl font-bold">How this module fits into BLINK</h2>
            <p className="mt-4 text-sm leading-7 text-slate-300">{moduleData.purpose}</p>
            <p className="mt-5 text-xs leading-6 text-slate-500">This page is a working navigation foundation. It does not claim that unfinished tools, integrations, or transactions are already active.</p>
          </div>

          <div className="rounded-2xl border border-white/10 bg-[#0d1422] p-6 md:p-8">
            <p className="text-xs font-bold tracking-[0.25em] text-blue-300">CONNECTED AREAS</p>
            <h2 className="mt-3 text-xl font-bold">Related BLINK modules</h2>
            <div className="mt-5 space-y-3">
              {moduleData.connections.map((item) => (
                <Link key={item.href + item.label} href={item.href} className="group block rounded-xl border border-white/10 bg-white/[0.02] p-4 transition hover:border-blue-400/40 hover:bg-blue-400/[0.06]">
                  <span className="flex items-center justify-between text-sm font-semibold text-white">
                    {item.label}
                    <span className="text-blue-300 transition group-hover:translate-x-1">↗</span>
                  </span>
                  <span className="mt-1 block text-xs leading-5 text-slate-400">{item.detail}</span>
                </Link>
              ))}
            </div>
          </div>
        </section>

        <footer className="mt-10 flex flex-wrap items-center justify-between gap-3 border-t border-white/10 pt-6 text-xs text-slate-500">
          <span>BLINK · Connect Beyond Boundaries</span>
          <Link href="/" className="text-blue-300 hover:text-white">Back to ecosystem</Link>
        </footer>
      </div>
    </main>
  );
}
