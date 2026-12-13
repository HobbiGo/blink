import { redirect } from "next/navigation";

// Company workspaces are retired from the BLIN9 Personal experience.
export default function RetiredCompanyPage() {
  redirect("/feed");
}
