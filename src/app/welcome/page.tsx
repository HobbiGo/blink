import { auth } from "@/lib/auth";
import { redirect } from "next/navigation";
import Link from "next/link";
import Blin9Logo from "@/components/Blin9Logo";

const QUICK_HIGHLIGHTS = [
  {
    badge: "FEED",
    title: "Vertical Stream",
    desc: "Foto, video, cerita, dan update dari komunitas.",
    href: "/feed",
    marker: "bg-[#dce3ee]",
  },
  {
    badge: "LIVE",
    title: "Live Studio",
    desc: "Saksikan dan mulai siaran langsung.",
    href: "/live",
    marker: "bg-[#e5484d]",
  },
  {
    badge: "PERSONAL",
    title: "Personal Account",
    desc: "Kelola profil dan identitas BLIN9 Anda.",
    href: "/account",
    marker: "bg-[#9aa7bc]",
  },
];

export default async function WelcomePage() {
  const session = await auth();
  if (!session?.user) redirect("/login");

  return (
    <main className="min-h-[100dvh] overflow-hidden bg-[#0b1220] text-[#f2efe9] selection:bg-[#e5484d]/30">
      <header className="sticky top-0 z-30 border-b border-white/10 bg-[#0b1220]/90 backdrop-blur-xl">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <Link href="/welcome" aria-label="BLIN9 Welcome" className="flex items-center">
            <Blin9Logo className="text-xl" />
          </Link>
          <nav aria-label="Quick navigation" className="flex shrink-0 items-center gap-2">
            <Link href="/account" className="whitespace-nowrap rounded-full border border-white/10 bg-[#101a2e] px-3 py-2 text-xs font-semibold text-[#dce3ee] transition hover:border-white/20 hover:text-white">
              Account
            </Link>
            <Link href="/feed" className="whitespace-nowrap rounded-full bg-[#f2efe9] px-4 py-2 text-xs font-extrabold text-[#0b1220] transition hover:bg-[#dce3ee]">
              Open Feed <span aria-hidden="true">→</span>
            </Link>
          </nav>
        </div>
      </header>

      <div className="mx-auto flex min-h-[calc(100dvh-57px)] max-w-5xl flex-col justify-between px-4 py-7 sm:px-6 sm:py-10">
        <section className="grid items-center gap-7 lg:grid-cols-[1.15fr_0.85fr] lg:gap-10">
          <div className="space-y-4">
            <div className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-[#101a2e] px-3 py-1.5 text-[10px] font-bold tracking-[0.12em] text-[#dce3ee]">
              <span className="h-2 w-2 rounded-full bg-[#e5484d]" />
              PERSONAL SOCIAL PLATFORM
            </div>

            <h1 className="max-w-2xl text-3xl font-black leading-[1.08] tracking-tight text-[#f2efe9] sm:text-5xl">
              Your world. Your people.
              <span className="block text-[#dce3ee]">Your stories.</span>
            </h1>

            <p className="max-w-xl text-sm leading-relaxed text-[#9aa7bc] sm:text-base">
              Semua cerita, foto, video, dan siaran langsung dalam satu ruang personal.
              Terhubung dan berbagi melalui BLIN9.
            </p>

            <div className="flex flex-wrap items-center gap-2.5 pt-1">
              <Link href="/feed" className="inline-flex min-h-11 items-center gap-2 rounded-full bg-[#e5484d] px-5 text-xs font-extrabold tracking-wide text-white shadow-lg shadow-[#e5484d]/15 transition hover:brightness-110 sm:text-sm">
                Masuk ke BLIN9 <span aria-hidden="true">→</span>
              </Link>
              <Link href="/live" className="inline-flex min-h-11 items-center gap-2 rounded-full border border-white/15 bg-[#141e32] px-4 text-xs font-bold text-[#f2efe9] transition hover:bg-[#192640] sm:text-sm">
                <span className="h-2 w-2 rounded-full bg-[#e5484d]" />
                Live Studio
              </Link>
            </div>
          </div>

          <aside className="rounded-2xl border border-white/10 bg-[#101a2e] p-3.5 shadow-2xl shadow-black/20 sm:p-4">
            <div className="mb-3 flex items-center justify-between border-b border-white/10 pb-3">
              <div className="flex items-center gap-2">
                <span className="rounded bg-[#e5484d] px-2 py-1 text-[9px] font-black tracking-wider text-white">BLIN9</span>
                <span className="text-xs font-bold text-[#f2efe9]">Quick Access</span>
              </div>
              <span className="text-[10px] font-medium text-[#9aa7bc]">Personal Mode</span>
            </div>

            <div className="space-y-2">
              {QUICK_HIGHLIGHTS.map((item) => (
                <Link key={item.badge} href={item.href} className="group flex items-center justify-between gap-3 rounded-xl border border-white/10 bg-[#141e32] p-3 transition hover:border-white/20 hover:bg-[#192640]">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className={`h-2 w-2 shrink-0 rounded-full ${item.marker}`} />
                      <span className="text-[10px] font-bold tracking-wider text-[#9aa7bc]">{item.badge}</span>
                    </div>
                    <p className="mt-1 truncate text-sm font-bold text-[#f2efe9]">{item.title}</p>
                    <p className="truncate text-xs text-[#9aa7bc]">{item.desc}</p>
                  </div>
                  <span className="shrink-0 text-sm font-bold text-[#dce3ee] transition-transform group-hover:translate-x-0.5" aria-hidden="true">→</span>
                </Link>
              ))}
            </div>
          </aside>
        </section>

        <footer className="mt-8 flex flex-wrap items-center justify-between gap-3 border-t border-white/10 pt-4 text-[11px] text-[#9aa7bc]">
          <span>BLIN9 <span className="px-1 text-[#536178]">•</span> CONNECT BEYOND BOUNDARIES</span>
          <nav aria-label="Footer navigation" className="flex items-center gap-4">
            <Link href="/feed" className="transition hover:text-white">Feed</Link>
            <Link href="/live" className="transition hover:text-white">Live</Link>
            <Link href="/account" className="transition hover:text-white">Personal Account</Link>
          </nav>
        </footer>
      </div>
    </main>
  );
}
