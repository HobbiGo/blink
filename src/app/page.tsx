import { auth, signOut } from "@/lib/auth";
import Link from "next/link";
import {
  Newspaper,
  ShoppingCart,
  Network,
  Users,
  Layers,
  MessageCircle,
  Video,
  Megaphone,
  Truck,
  Wallet,
  ArrowUpRight,
  ArrowRight,
  Globe,
  Building2,
  MapPin,
  Languages,
  Sparkles,
} from "lucide-react";

const modules = [
  {
    name: "BLINK Feed",
    category: "DISCOVER",
    description:
      "Discover global business news, insights, updates, and opportunities.",
    icon: Newspaper,
    color: "blue",
    number: "01",
    href: "/feed",
  },
  {
    name: "BLINK Market",
    category: "TRADE",
    description:
      "Connect buyers and suppliers. Discover products, samples, and RFQs.",
    icon: ShoppingCart,
    color: "cyan",
    number: "02",
    href: "/modules/market",
  },
  {
    name: "BLINK Connect",
    category: "NETWORK",
    description:
      "Build meaningful professional and business relationships worldwide.",
    icon: Network,
    color: "purple",
    number: "03",
    href: "/modules/connect",
  },
  {
    name: "BLINK Circle",
    category: "COMMUNITY",
    description: "Join communities, share knowledge, and grow together.",
    icon: Users,
    color: "pink",
    number: "04",
    href: "/modules/circle",
  },
  {
    name: "BLINK Hub",
    category: "COLLABORATE",
    description: "Collaborate, exchange knowledge, and develop new ideas.",
    icon: Layers,
    color: "orange",
    number: "05",
    href: "/modules/hub",
  },
  {
    name: "BLINK Chat",
    category: "COMMUNICATE",
    description:
      "Connect and communicate with people and businesses worldwide.",
    icon: MessageCircle,
    color: "green",
    number: "06",
    href: "/modules/chat",
  },
  {
    name: "BLINK Meet",
    category: "MEET",
    description:
      "Experience real-time video meetings with up to 10 participants.",
    icon: Video,
    color: "blue",
    number: "07",
    href: "/modules/meet",
  },
  {
    name: "BLINK Ads",
    category: "GROW",
    description:
      "Promote products, services, and business opportunities globally.",
    icon: Megaphone,
    color: "pink",
    number: "08",
    href: "/modules/ads",
  },
  {
    name: "BLINK Logistics",
    category: "DELIVER",
    description: "Connect with logistics services and shipment solutions.",
    icon: Truck,
    color: "cyan",
    number: "09",
    href: "/modules/logistics",
  },
  {
    name: "BLINK Finance",
    category: "FINANCE",
    description:
      "Manage billing, payments, transactions, and financial records.",
    icon: Wallet,
    color: "purple",
    number: "10",
    href: "/modules/finance",
  },
];

const accentMap: Record<string, { badge: string; icon: string; border: string }> = {
  blue: {
    badge: "text-sky-400 bg-sky-500/15 border-sky-400/30",
    icon: "text-sky-400",
    border: "hover:border-sky-400/60",
  },
  cyan: {
    badge: "text-cyan-300 bg-cyan-500/15 border-cyan-400/30",
    icon: "text-cyan-300",
    border: "hover:border-cyan-400/60",
  },
  purple: {
    badge: "text-indigo-300 bg-indigo-500/15 border-indigo-400/30",
    icon: "text-indigo-300",
    border: "hover:border-indigo-400/60",
  },
  pink: {
    badge: "text-blue-300 bg-blue-500/15 border-blue-400/30",
    icon: "text-blue-300",
    border: "hover:border-blue-400/60",
  },
  orange: {
    badge: "text-sky-300 bg-sky-500/15 border-sky-400/30",
    icon: "text-sky-300",
    border: "hover:border-sky-400/60",
  },
  green: {
    badge: "text-teal-300 bg-teal-500/15 border-teal-400/30",
    icon: "text-teal-300",
    border: "hover:border-teal-400/60",
  },
};

export default async function Home() {
  const session = await auth();
  const isLoggedIn = Boolean(session?.user);
  const userName =
    session?.user?.name || session?.user?.email || "My Account";

  return (
    <main className="relative min-h-screen bg-[#030917] text-white selection:bg-cyan-500/30 selection:text-cyan-200 overflow-x-hidden">
      {/* Ambient Dark Blue Glows */}
      <div className="pointer-events-none fixed inset-0 z-0">
        <div className="absolute -top-36 right-[-10%] h-[620px] w-[620px] rounded-full bg-blue-600/20 blur-[140px]" />
        <div className="absolute top-[30%] left-[-12%] h-[520px] w-[520px] rounded-full bg-cyan-500/10 blur-[130px]" />
        <div
          className="absolute inset-0 opacity-[0.06]"
          style={{
            backgroundImage:
              "linear-gradient(to right, #38bdf8 1px, transparent 1px), linear-gradient(to bottom, #38bdf8 1px, transparent 1px)",
            backgroundSize: "48px 48px",
          }}
        />
      </div>

      {/* HEADER */}
      <header className="sticky top-0 z-50 border-b border-blue-500/15 bg-[#040c1f]/80 backdrop-blur-xl">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:h-20 sm:px-6 lg:px-8">
          <a
            href="#home"
            className="group flex items-center gap-2.5 text-white"
            aria-label="BLINK Home"
          >
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-cyan-400 via-blue-500 to-blue-700 shadow-[0_0_20px_rgba(37,99,235,0.55)] transition-transform group-hover:scale-105">
              <span className="text-lg font-black italic text-white">B</span>
            </div>
            <span className="text-xl font-extrabold tracking-wider">
              BLINK<span className="text-cyan-400">.</span>
            </span>
          </a>

          <nav className="main-nav hidden items-center gap-7 text-sm font-medium text-slate-300 md:flex">
            <a
              href="#home"
              className="rounded-lg border border-blue-500/30 bg-blue-600/20 px-3.5 py-1.5 text-white"
            >
              Home
            </a>
            <a
              href="#ecosystem"
              className="transition-colors hover:text-cyan-300"
            >
              Ecosystem
            </a>
            <a
              href="#about"
              className="transition-colors hover:text-cyan-300"
            >
              About
            </a>
          </nav>

          <div className="header-actions flex items-center gap-3">
            {isLoggedIn ? (
              <>
                <span className="sign-in hidden max-w-[180px] truncate rounded-full border border-blue-400/25 bg-slate-900/80 px-3.5 py-1.5 text-xs font-medium text-cyan-200 sm:inline-block">
                  {userName}
                </span>

                <form
                  action={async () => {
                    "use server";
                    await signOut({ redirectTo: "/" });
                  }}
                >
                  <button
                    type="submit"
                    className="header-button inline-flex items-center gap-1.5 rounded-full border border-blue-400/30 bg-slate-900/90 px-4 py-2 text-xs font-semibold text-white transition hover:border-cyan-400 hover:bg-blue-950/70 sm:text-sm"
                  >
                    Sign Out <span>↗</span>
                  </button>
                </form>
              </>
            ) : (
              <>
                <a
                  href="/login"
                  className="sign-in px-3 py-2 text-xs font-medium text-slate-300 transition hover:text-white sm:text-sm"
                >
                  Sign In
                </a>

                <a
                  href="/register"
                  className="header-button inline-flex items-center gap-1.5 rounded-full bg-gradient-to-r from-blue-600 to-cyan-500 px-4 py-2 text-xs font-semibold text-white shadow-[0_0_22px_rgba(14,165,233,0.45)] transition hover:brightness-110 sm:px-5 sm:text-sm"
                >
                  Register <span>↗</span>
                </a>
              </>
            )}
          </div>
        </div>
      </header>

      {/* HERO */}
      <section
        className="hero relative z-10 mx-auto max-w-7xl px-4 pt-12 pb-10 sm:px-6 sm:pt-16 lg:px-8"
        id="home"
      >
        <div className="hero-glow pointer-events-none absolute top-10 right-0 h-80 w-80 rounded-full bg-cyan-400/15 blur-[110px]" />

        <div className="grid items-center gap-12 lg:grid-cols-12">
          <div className="hero-content space-y-6 lg:col-span-7">
            <div className="eyebrow inline-flex items-center gap-2.5 rounded-full border border-blue-400/25 bg-slate-900/90 px-3.5 py-1.5 text-xs font-semibold tracking-wider text-slate-200">
              <span className="status-dot h-2 w-2 rounded-full bg-emerald-400 shadow-[0_0_8px_#34d399]" />
              GLOBAL BUSINESS ECOSYSTEM
            </div>

            <h1 className="text-4xl font-bold leading-[1.1] tracking-tight sm:text-5xl lg:text-[62px]">
              The world of business.
              <br />
              <span className="bg-gradient-to-r from-cyan-300 via-sky-400 to-blue-500 bg-clip-text text-transparent">
                Connected.
              </span>
            </h1>

            <p className="hero-description max-w-xl text-base leading-relaxed text-slate-300 sm:text-lg">
              One ecosystem. Endless possibilities. Connect businesses, people,
              ideas, and opportunities across the world with BLINK.
            </p>

            <div className="hero-buttons flex flex-wrap items-center gap-4 pt-1">
              {isLoggedIn ? (
                <Link
                  href="/feed"
                  className="primary-button inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-blue-600 via-blue-500 to-cyan-500 px-7 py-3.5 text-sm font-semibold text-white shadow-[0_0_28px_rgba(37,99,235,0.5)] transition hover:brightness-110 sm:text-base"
                >
                  Open BLINK Feed <span>↗</span>
                </Link>
              ) : (
                <>
                  <a
                    href="/register"
                    className="primary-button inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-blue-600 via-blue-500 to-cyan-500 px-7 py-3.5 text-sm font-semibold text-white shadow-[0_0_28px_rgba(37,99,235,0.5)] transition hover:brightness-110 sm:text-base"
                  >
                    Get Started <span>↗</span>
                  </a>

                  <a
                    href="/login"
                    className="secondary-button inline-flex items-center gap-2 rounded-full border border-blue-400/25 bg-slate-900/75 px-6 py-3.5 text-sm font-medium text-slate-100 backdrop-blur-md transition hover:border-cyan-400/50 hover:bg-slate-800/90 sm:text-base"
                  >
                    Sign In <span>→</span>
                  </a>
                </>
              )}
            </div>

            <div className="hero-caption flex items-center gap-3 pt-2 text-xs font-semibold tracking-widest text-cyan-300/80 uppercase">
              <span className="caption-line h-[1px] w-8 bg-cyan-400/50" />
              CONNECT BEYOND BOUNDARIES
            </div>
          </div>

          {/* BRAND VISUAL */}
          <div className="hero-visual relative flex items-center justify-center lg:col-span-5">
            <div className="relative flex h-72 w-72 items-center justify-center sm:h-96 sm:w-96">
              <div className="orbit orbit-one absolute inset-0 rounded-full border border-cyan-400/20" />
              <div className="orbit orbit-two absolute inset-6 rounded-full border border-dashed border-blue-400/30" />
              <div className="orbit orbit-three absolute inset-12 rounded-full border border-sky-400/20" />

              <div className="visual-core relative flex h-48 w-48 items-center justify-center rounded-full border border-cyan-300/35 bg-gradient-to-b from-cyan-400/20 via-blue-950/60 to-[#030917] shadow-[0_0_60px_rgba(56,189,248,0.3)] sm:h-60 sm:w-60">
                <div className="core-inner flex flex-col items-center text-center">
                  <span className="core-b text-2xl text-cyan-300">◇</span>
                  <span className="core-name mt-1 text-2xl font-extrabold tracking-widest text-white">
                    BLINK
                  </span>
                  <span className="core-caption mt-1 text-[11px] font-semibold tracking-widest text-cyan-200/80">
                    GLOBAL CONNECTION
                  </span>
                </div>
              </div>

              <div className="orbit-node node-one absolute top-3 right-10 flex h-9 w-9 items-center justify-center rounded-full border border-cyan-400/40 bg-[#071530] text-sm text-cyan-300 shadow-[0_0_15px_rgba(34,211,238,0.35)]">
                ✦
              </div>
              <div className="orbit-node node-two absolute bottom-8 right-2 flex h-9 w-9 items-center justify-center rounded-full border border-blue-400/40 bg-[#071530] text-sm text-sky-300">
                ◈
              </div>
              <div className="orbit-node node-three absolute bottom-4 left-10 flex h-9 w-9 items-center justify-center rounded-full border border-cyan-400/40 bg-[#071530] text-sm text-cyan-300">
                ◎
              </div>
              <div className="orbit-node node-four absolute top-12 left-2 flex h-9 w-9 items-center justify-center rounded-full border border-blue-400/40 bg-[#071530] text-sm text-blue-300">
                ⌘
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* GLOBAL STRIP */}
      <section className="trust-strip relative z-10 mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 gap-4 rounded-2xl border border-blue-500/20 bg-gradient-to-r from-[#081530]/90 via-[#0a1b3d]/85 to-[#081530]/90 p-5 backdrop-blur-md sm:grid-cols-3 sm:divide-x sm:divide-blue-500/20">
          <div className="flex items-center gap-3.5 sm:px-4">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-cyan-400/30 bg-cyan-500/15 text-cyan-300">
              <Globe className="h-5 w-5" />
            </div>
            <div>
              <strong className="block text-lg font-bold text-white">
                ONE
              </strong>
              <span className="text-xs tracking-wider text-slate-400">
                CONNECTED ECOSYSTEM
              </span>
            </div>
          </div>

          <div className="flex items-center gap-3.5 sm:px-6">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-sky-400/30 bg-sky-500/15 text-sky-300">
              <Building2 className="h-5 w-5" />
            </div>
            <div>
              <strong className="block text-lg font-bold text-white">
                GLOBAL
              </strong>
              <span className="text-xs tracking-wider text-slate-400">
                BUSINESS NETWORK
              </span>
            </div>
          </div>

          <div className="flex items-center gap-3.5 sm:px-6">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-blue-400/30 bg-blue-500/15 text-blue-300">
              <MapPin className="h-5 w-5" />
            </div>
            <div>
              <strong className="block text-lg font-bold text-white">
                INTEGRATED
              </strong>
              <span className="text-xs tracking-wider text-slate-400">
                DIGITAL EXPERIENCE
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* ECOSYSTEM (10 MODULES) */}
      <section
        className="ecosystem-section relative z-10 mx-auto max-w-7xl px-4 py-14 sm:px-6 sm:py-16 lg:px-8"
        id="ecosystem"
      >
        <div className="section-heading mb-10 flex flex-col justify-between gap-6 md:flex-row md:items-end">
          <div className="space-y-2.5">
            <div className="section-label inline-flex items-center gap-2 text-xs font-semibold tracking-widest text-cyan-400 uppercase">
              <span className="h-[1px] w-6 bg-cyan-400/60" />
              THE BLINK ECOSYSTEM
            </div>

            <h2 className="text-3xl font-bold tracking-tight text-white sm:text-4xl">
              Everything works.
              <br />
              <span className="bg-gradient-to-r from-cyan-300 to-blue-400 bg-clip-text text-transparent">
                Better together.
              </span>
            </h2>
          </div>

          <p className="max-w-md text-sm leading-relaxed text-slate-400 sm:text-base">
            A connected suite of digital experiences designed to help
            businesses discover, communicate, collaborate, trade, and grow.
          </p>
        </div>

        <div className="module-grid grid grid-cols-2 gap-3.5 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-5 lg:gap-4">
          {modules.map((module) => {
            const IconComponent = module.icon;
            const style = accentMap[module.color] ?? accentMap.blue;

            return (
              <Link
                href={module.href}
                className={`module-card ${module.color} group relative flex flex-col justify-between rounded-2xl border border-blue-500/20 bg-gradient-to-b from-[#0b1836]/85 to-[#060e22]/95 p-4 shadow-[0_8px_30px_rgba(2,6,23,0.6)] transition-all duration-300 hover:-translate-y-0.5 hover:shadow-[0_0_25px_rgba(56,189,248,0.2)] sm:p-5 ${style.border}`}
                key={module.number}
                aria-label={`Open ${module.name}`}
              >
                <div>
                  <div className="module-top mb-3.5 flex items-center justify-between">
                    <span
                      className={`module-icon flex h-10 w-10 items-center justify-center rounded-xl border ${style.badge}`}
                    >
                      <IconComponent className={`h-5 w-5 ${style.icon}`} />
                    </span>

                    <span className="module-number font-mono text-xs font-semibold text-slate-500 group-hover:text-cyan-400">
                      {module.number}
                    </span>
                  </div>

                  <div className="module-category text-[10px] font-bold tracking-widest text-cyan-400/90 uppercase">
                    {module.category}
                  </div>

                  <h3 className="mt-1 text-sm font-bold text-white transition-colors group-hover:text-cyan-300 sm:text-base">
                    {module.name}
                  </h3>

                  <p className="mt-1.5 text-xs leading-relaxed text-slate-400 line-clamp-3">
                    {module.description}
                  </p>
                </div>

                <div className="module-arrow mt-4 flex items-center justify-end text-sm text-slate-400 transition-transform group-hover:translate-x-1 group-hover:text-cyan-300">
                  <ArrowUpRight className="h-4 w-4" />
                </div>
              </Link>
            );
          })}
        </div>
      </section>

      {/* GLOBAL TRANSLATION */}
      <section className="translation-section relative z-10 mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
        <div className="grid items-center gap-10 rounded-3xl border border-blue-500/20 bg-gradient-to-br from-[#081633]/90 to-[#040b1d]/95 p-6 backdrop-blur-md sm:p-10 lg:grid-cols-12">
          <div className="translation-visual relative flex items-center justify-center lg:col-span-5">
            <div className="relative flex h-60 w-60 items-center justify-center rounded-full border border-cyan-400/25 bg-blue-950/30">
              <div className="translation-orbit flex flex-wrap items-center justify-center gap-2 px-6 text-xs font-bold text-cyan-300">
                <span className="rounded-full border border-cyan-400/30 bg-slate-900/90 px-2.5 py-1">
                  EN
                </span>
                <span className="rounded-full border border-cyan-400/30 bg-slate-900/90 px-2.5 py-1">
                  ID
                </span>
                <span className="rounded-full border border-cyan-400/30 bg-slate-900/90 px-2.5 py-1">
                  中文
                </span>
                <span className="rounded-full border border-cyan-400/30 bg-slate-900/90 px-2.5 py-1">
                  ES
                </span>
                <span className="rounded-full border border-cyan-400/30 bg-slate-900/90 px-2.5 py-1">
                  FR
                </span>
                <span className="rounded-full border border-cyan-400/30 bg-slate-900/90 px-2.5 py-1">
                  AR
                </span>
              </div>

              <div className="translation-center absolute -bottom-3 flex items-center gap-2 rounded-2xl border border-cyan-400/40 bg-[#06122b] px-4 py-2 shadow-[0_0_25px_rgba(34,211,238,0.25)]">
                <Languages className="h-4 w-4 text-cyan-300" />
                <strong className="text-xs font-bold tracking-wider text-white">
                  BLINK
                </strong>
                <small className="text-[10px] text-cyan-300">
                  GLOBAL LANGUAGE
                </small>
              </div>
            </div>
          </div>

          <div className="translation-content space-y-5 lg:col-span-7">
            <div className="section-label inline-flex items-center gap-2 text-xs font-semibold tracking-widest text-cyan-400 uppercase">
              <Sparkles className="h-3.5 w-3.5" />
              WITHOUT LANGUAGE BARRIERS
            </div>

            <h2 className="text-3xl font-bold tracking-tight text-white sm:text-4xl">
              Speak globally.
              <br />
              <span className="bg-gradient-to-r from-cyan-300 to-blue-400 bg-clip-text text-transparent">
                Connect naturally.
              </span>
            </h2>

            <p className="max-w-xl text-sm leading-relaxed text-slate-300 sm:text-base">
              A centralized translation experience designed to help people and
              businesses communicate across languages throughout the BLINK
              ecosystem.
            </p>

            <div className="translation-tags flex flex-wrap gap-2.5 pt-1">
              {["Messages", "Business Content", "Documents"].map((tag) => (
                <span
                  key={tag}
                  className="rounded-full border border-blue-400/25 bg-blue-950/50 px-4 py-1.5 text-xs font-medium text-cyan-200"
                >
                  {tag}
                </span>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* VISION */}
      <section
        className="vision-section relative z-10 mx-auto max-w-4xl px-4 py-16 text-center sm:px-6"
        id="about"
      >
        <div className="vision-label text-xs font-semibold tracking-widest text-cyan-400 uppercase">
          A NEW WAY TO CONNECT
        </div>

        <h2 className="mt-3 text-3xl font-bold tracking-tight text-white sm:text-4xl">
          Not just another platform.
          <br />
          <span className="bg-gradient-to-r from-cyan-300 to-blue-400 bg-clip-text text-transparent">
            A world of connections.
          </span>
        </h2>

        <p className="mx-auto mt-4 max-w-2xl text-sm leading-relaxed text-slate-300 sm:text-base">
          BLINK brings business communication, discovery, collaboration, and
          opportunities into one connected global environment.
        </p>

        <div className="mt-7">
          <a
            href="#home"
            className="primary-button inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-blue-600 to-cyan-500 px-6 py-3 text-sm font-semibold text-white shadow-[0_0_25px_rgba(37,99,235,0.45)] transition hover:brightness-110"
          >
            Back to top <ArrowRight className="h-4 w-4 -rotate-90" />
          </a>
        </div>
      </section>

      {/* FOOTER */}
      <footer className="site-footer relative z-10 border-t border-blue-500/15 bg-[#020713]/90">
        <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-4 px-4 py-6 text-xs text-slate-400 sm:flex-row sm:px-6 lg:px-8">
          <a href="#home" className="brand flex items-center gap-2 text-white">
            <span className="brand-symbol text-cyan-400">◇</span>
            <span className="font-bold tracking-wider">
              BLINK<span className="brand-dot text-cyan-400">.</span>
            </span>
          </a>

          <span>© 2026 BLINK. Building a connected business world.</span>

          <span className="font-semibold tracking-wider text-cyan-300/80">
            CONNECT BEYOND BOUNDARIES.
          </span>
        </div>
      </footer>
    </main>
  );
}
