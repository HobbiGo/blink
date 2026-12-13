import { auth } from "@/lib/auth";
import { redirect } from "next/navigation";
import Link from "next/link";
import Blin9Logo from "@/components/Blin9Logo";
import WelcomeTransition from "@/components/WelcomeTransition";

export default async function WelcomePage() {
  const session = await auth();
  if (!session?.user) redirect("/login");

  return (
    <main className="blin9-welcome-screen">
      <div className="blin9-welcome-glow" aria-hidden="true" />
      <div className="blin9-welcome-content">
        <Blin9Logo className="blin9-welcome-logo" />
        <p className="blin9-welcome-tagline">CONNECT BEYOND BOUNDARIES</p>
        <span className="blin9-welcome-rule" aria-hidden="true" />
        <p className="blin9-welcome-message">Your world. Your people. Your stories.</p>
        <div className="blin9-welcome-loading"><span /> Menyiapkan halaman utama</div>
        <Link href="/feed" className="mt-7 inline-flex min-h-11 items-center justify-center rounded-full border border-blue-300/40 bg-blue-500/15 px-6 text-sm font-semibold text-blue-100 transition hover:bg-blue-500/25 focus:outline-none focus:ring-2 focus:ring-blue-300">Masuk ke BLIN9 <span className="ml-2" aria-hidden="true">→</span></Link>
      </div>
      <WelcomeTransition />
    </main>
  );
}
