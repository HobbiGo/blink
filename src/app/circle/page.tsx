import { redirect } from "next/navigation";

// Circle was retired when BLIN9 became a social-media-only platform.
export default function CirclePage() {
  redirect("/feed");
}
