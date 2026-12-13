import { redirect } from "next/navigation";

// Keep internal account test utilities out of the member-facing BLIN9 experience.
export default function AccountTestRedirect() {
  redirect("/feed");
}
