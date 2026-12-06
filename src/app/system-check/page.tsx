import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import SystemCheckDashboard from "@/components/SystemCheckDashboard";
import { isDeveloperConsoleUser } from "@/lib/system-check-access";

export const dynamic = "force-dynamic";

export default async function SystemCheckPage() {
  const session = await auth();
  if (!session?.user) redirect("/login?callbackUrl=%2Fsystem-check");
  if (!isDeveloperConsoleUser(session.user.email)) redirect("/dashboard");

  return <SystemCheckDashboard />;
}
