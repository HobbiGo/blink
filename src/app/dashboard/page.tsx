
import { auth, signOut } from "@/lib/auth";
import { redirect } from "next/navigation";
import Link from "next/link";

export const runtime = "nodejs";

const modules = [
  { name: "BLINK Feed", description: "Global business updates, news and discussions.", icon: "◈", href: "/feed", category: "DISCOVER" },
  { name: "BLINK Market", description: "Discover products, buyers, suppliers and RFQs.", icon: "◇", href: "/modules/market", category: "TRADE" },
  { name: "BLINK Connect", description: "Build professional and business relationships.", icon: "⌘", href: "/modules/connect", category: "NETWORK" },
  { name: "BLINK Circle", description: "Join communities and share knowledge.", icon: "◎", href: "/modules/circle", category: "COMMUNITY" },
  { name: "BLINK Hub", description: "Collaborate, exchange knowledge and develop ideas.", icon: "▦", href: "/modules/hub", category: "COLLABORATE" },
  { name: "BLINK Chat", description: "Communicate with people and businesses.", icon: "◌", href: "/modules/chat", category: "COMMUNICATE" },
  { name: "BLINK Meet", description: "Connect through online business meetings.", icon: "◉", href: "/modules/meet", category: "MEETINGS" },
  { name: "BLINK Ads", description: "Promote products, services and opportunities.", icon: "✧", href: "/modules/ads", category: "GROW" },
  { name: "BLINK Logistics", description: "Connect with logistics and shipment solutions.", icon: "⇢", href: "/modules/logistics", category: "DELIVER" },
  { name: "BLINK Finance", description: "Billing, payment integrations and financial records.", icon: "▤", href: "/modules/finance", category: "FINANCE" },
];

export default async function DashboardPage() {
  const session = await auth();

  if (!session?.user) {
    redirect("/login");
  }

  const userName = session.user.name || "BLINK Member";
  const userEmail = session.user.email || "";

  return (
    <main className="min-h-screen bg-[#070b14] text-white">

      {/* SIDEBAR */}
      <div className="flex min-h-screen">

        <aside className="hidden w-64 shrink-0 border-r border-white/10 bg-[#0a101d] p-6 md:flex md:flex-col">

          <Link href="/dashboard" className="mb-12">
            <div className="text-3xl font-black tracking-tight">
              BLINK<span className="text-blue-500">.</span>
            </div>
            <p className="mt-1 text-[10px] tracking-[3px] text-gray-500">
              CONNECT BEYOND BOUNDARIES
            </p>
          </Link>

          <p className="mb-4 text-xs font-semibold tracking-widest text-gray-500">
            WORKSPACE
          </p>

          <nav className="space-y-2">
            <Link
              href="/dashboard"
              className="flex items-center gap-3 rounded-xl border border-blue-500/20 bg-blue-500/10 px-4 py-3 text-sm text-blue-400"
            >
              <span>⌂</span>
              Dashboard
            </Link>

            {modules.map((module) => (
              <Link
                key={module.name}
                href={module.href}
                className="flex items-center gap-3 rounded-xl px-4 py-3 text-sm text-gray-400 transition hover:bg-white/5 hover:text-white"
              >
                <span>{module.icon}</span>
                {module.name}
              </Link>
            ))}
          </nav>

          <div className="mt-auto border-t border-white/10 pt-6">
            <p className="mb-3 truncate text-sm font-semibold">
              {userName}
            </p>
            <p className="mb-5 truncate text-xs text-gray-500">
              {userEmail}
            </p>

            <form
              action={async () => {
                "use server";
                await signOut({ redirectTo: "/login" });
              }}
            >
              <button
                type="submit"
                className="w-full rounded-xl border border-white/10 px-4 py-3 text-left text-sm text-gray-400 transition hover:border-red-500/30 hover:text-red-400"
              >
                ↗ Sign Out
              </button>
            </form>
          </div>
        </aside>

        {/* MAIN CONTENT */}
        <section className="min-w-0 flex-1">

          {/* HEADER */}
          <header className="flex items-center justify-between border-b border-white/10 px-5 py-5 md:px-10">

            <div>
              <div className="text-2xl font-black md:hidden">
                BLINK<span className="text-blue-500">.</span>
              </div>
              <p className="hidden text-sm text-gray-400 md:block">
                Global Business Ecosystem
              </p>
              <p className="text-xs text-gray-500 md:hidden">
                Your business workspace
              </p>
            </div>

            <div className="flex items-center gap-3">
              <div className="hidden text-right sm:block">
                <p className="text-sm font-semibold">{userName}</p>
                <p className="text-xs text-gray-500">Member Account</p>
              </div>

              <div className="flex h-10 w-10 items-center justify-center rounded-full border border-blue-400/30 bg-blue-500/15 font-bold text-blue-400">
                {userName.charAt(0).toUpperCase()}
              </div>

              <form
                action={async () => {
                  "use server";
                  await signOut({ redirectTo: "/login" });
                }}
              >
                <button
                  type="submit"
                  className="rounded-lg border border-white/10 px-3 py-2 text-xs text-gray-400 hover:text-white md:hidden"
                >
                  Exit
                </button>
              </form>
            </div>
          </header>

          {/* DASHBOARD */}
          <div className="mx-auto max-w-7xl p-5 md:p-10">

            {/* WELCOME */}
            <div className="relative mb-10 overflow-hidden rounded-3xl border border-blue-400/20 bg-gradient-to-br from-[#12264a] via-[#101c35] to-[#10131e] p-7 md:p-12">

              <div className="absolute -right-20 -top-24 h-72 w-72 rounded-full bg-blue-500/10 blur-3xl" />

              <div className="relative z-10">
                <span className="rounded-full border border-blue-400/30 bg-blue-400/10 px-3 py-1.5 text-[10px] font-bold tracking-widest text-blue-300">
                  YOUR GLOBAL WORKSPACE
                </span>

                <h1 className="mt-6 text-3xl font-black leading-tight md:text-5xl">
                  Welcome to BLINK,
                  <br />
                  <span className="text-blue-400">{userName}.</span>
                </h1>

                <p className="mt-4 max-w-xl text-sm leading-7 text-gray-300 md:text-base">
                  One connected ecosystem for communication,
                  collaboration and global business opportunities.
                </p>

                <div className="mt-8 flex flex-wrap gap-3">
                  <Link
                    href="/feed"
                    className="rounded-xl bg-blue-600 px-6 py-3 text-sm font-bold transition hover:bg-blue-500"
                  >
                    Explore BLINK →
                  </Link>

                  <Link
                    href="/modules/hub"
                    className="rounded-xl border border-white/20 px-6 py-3 text-sm font-semibold transition hover:bg-white/10"
                  >
                    Open Business Hub
                  </Link>
                </div>
              </div>
            </div>

            {/* ACCOUNT INFORMATION */}
            <div className="mb-10 grid gap-4 sm:grid-cols-2">

              <div className="rounded-2xl border border-white/10 bg-[#0d1422] p-5">
                <p className="text-xs font-semibold tracking-widest text-gray-500">
                  ACCOUNT STATUS
                </p>
                <div className="mt-4 flex items-center gap-3">
                  <span className="h-2.5 w-2.5 rounded-full bg-green-400" />
                  <span className="text-lg font-bold">Authenticated</span>
                </div>
                <p className="mt-2 text-xs text-gray-500">
                  Your session is active.
                </p>
              </div>

              <div className="rounded-2xl border border-white/10 bg-[#0d1422] p-5">
                <p className="text-xs font-semibold tracking-widest text-gray-500">
                  SIGNED IN AS
                </p>
                <p className="mt-4 truncate text-lg font-bold">
                  {userName}
                </p>
                <p className="mt-2 truncate text-xs text-gray-500">
                  {userEmail}
                </p>
              </div>
            </div>

            {/* ECOSYSTEM */}
            <div className="mb-6 flex items-end justify-between">
              <div>
                <p className="text-xs font-bold tracking-[3px] text-blue-400">
                  THE ECOSYSTEM
                </p>
                <h2 className="mt-2 text-2xl font-black">
                  Explore BLINK
                </h2>
                <p className="mt-2 text-sm text-gray-500">
                  Your connected global business platform.
                </p>
              </div>

              <span className="hidden text-xs text-gray-500 sm:block">
                10 Core Modules
              </span>
            </div>

            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">

              {modules.map((module) => (
                <Link
                  key={module.name}
                  href={module.href}
                  className="group rounded-2xl border border-white/10 bg-[#0d1422] p-6 transition duration-300 hover:-translate-y-1 hover:border-blue-500/40 hover:bg-[#111d31]"
                >
                  <div className="flex items-center justify-between">
                    <div className="flex h-12 w-12 items-center justify-center rounded-xl border border-blue-400/20 bg-blue-500/10 text-2xl text-blue-400">
                      {module.icon}
                    </div>

                    <span className="text-xl text-gray-600 transition group-hover:translate-x-1 group-hover:text-blue-400">
                      →
                    </span>
                  </div>

                  <p className="mt-6 text-[10px] font-bold tracking-[2px] text-blue-400">
                    {module.category}
                  </p>

                  <h3 className="mt-2 text-lg font-bold">
                    {module.name}
                  </h3>

                  <p className="mt-2 text-sm leading-6 text-gray-500">
                    {module.description}
                  </p>
                </Link>
              ))}

            </div>

            {/* FOOTER */}
            <footer className="mt-14 border-t border-white/10 py-7 text-center">
              <p className="text-xs text-gray-500">
                BLINK. — Connect Beyond Boundaries.
              </p>
              <p className="mt-2 text-[10px] tracking-widest text-gray-600">
                GLOBAL BUSINESS ECOSYSTEM
              </p>
            </footer>

          </div>
        </section>
      </div>
    </main>
  );
}
