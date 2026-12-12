import { redirect } from "next/navigation";

// Legacy business module landing pages are retired in BLIN9.
export default function RetiredPage() {
  redirect("/feed");
}
