import { redirect } from "next/navigation";

// Social invitations are managed in Connect → Received.
export default function InvitationsPage() {
  redirect("/connect?view=incoming");
}
