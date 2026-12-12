import { auth } from "@/lib/auth";
import { redirect } from "next/navigation";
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
        <div className="blin9-welcome-loading"><span /> Preparing your feed</div>
      </div>
      <WelcomeTransition />
    </main>
  );
}
