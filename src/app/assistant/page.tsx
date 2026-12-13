import { redirect } from "next/navigation";

// The legacy business assistant is not part of the BLIN9 social-media experience.
export default function RetiredPage() {
  redirect("/feed");
}
