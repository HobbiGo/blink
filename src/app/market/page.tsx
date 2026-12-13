import { redirect } from "next/navigation";

// Market is not part of the BLIN9 social-media experience.
export default function RetiredPage() {
  redirect("/feed");
}
