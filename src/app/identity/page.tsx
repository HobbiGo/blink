import { redirect } from "next/navigation";

// BLIN9 uses one Personal Account identity in the social-only experience.
export default function IdentityPage() {
  redirect("/account");
}
