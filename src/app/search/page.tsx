import { redirect } from "next/navigation";

// Legacy ecosystem search is replaced by BLIN9 Feed and Discover.
export default function RetiredPage() {
  redirect("/feed");
}
