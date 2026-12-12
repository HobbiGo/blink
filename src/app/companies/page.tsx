import { redirect } from "next/navigation";

// BLIN9 now offers Personal accounts only.
export default function CompaniesPage() {
  redirect("/feed");
}
