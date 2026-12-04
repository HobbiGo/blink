import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import SystemCheckDashboard from "@/components/SystemCheckDashboard";

export const dynamic = "force-dynamic";

export default async function SystemCheckPage() {
  const session = await auth();
  if (!session?.user) redirect("/login?callbackUrl=%2Fsystem-check");

  return <SystemCheckDashboard />;
}
