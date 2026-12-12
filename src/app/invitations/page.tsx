import { redirect } from "next/navigation";

// Company invitations are retired with the Personal-only BLIN9 experience.
export default function InvitationsPage() {
  redirect("/feed");
}
