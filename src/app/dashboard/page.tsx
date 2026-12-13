import { redirect } from "next/navigation";

// BLIN9 is a social-media-only experience.
// Keep this legacy URL working, but route members to the current Feed.
export default function DashboardPage() {
  redirect("/feed");
}
