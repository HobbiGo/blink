import { redirect } from "next/navigation";

// Hub was retired when BLIN9 became a social-media-only platform.
export default function HubPage() {
  redirect("/feed");
}
