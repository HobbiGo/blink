import Link from "next/link";
import { auth } from "@/lib/auth";
import { db } from "@/lib/db";
import PublicProfileFeed from "./public-profile-feed";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Profile = {
  user_id: number;
  full_name: string | null;
  username: string;
  avatar_url: string | null;
  headline: string | null;
  bio: string | null;
  country: string | null;
  city: string | null;
  website: string | null;
  visibility: "public" | "private" | "connections";
  can_view: boolean;
};

type PageProps = {
  params: Promise<{ username: string }>;
};

async function getProfile(username: string, viewerId: number | null): Promise<{
  profile: Profile | null;
  status: number;
}> {
  try {
    const result = await db.query(
      `SELECT
         p.user_id, p.full_name, p.username, p.avatar_url, p.headline, p.bio,
         p.country, p.city, p.website, p.visibility,
         CASE
           WHEN p.user_id = $2 THEN TRUE
           WHEN p.visibility = 'public' THEN TRUE
           WHEN p.visibility = 'connections' AND $2::INTEGER IS NOT NULL
             AND EXISTS (
               SELECT 1
               FROM user_connections uc
               WHERE uc.status = 'accepted'
                 AND (
                   (uc.requester_id = p.user_id AND uc.recipient_id = $2)
                   OR
                   (uc.recipient_id = p.user_id AND uc.requester_id = $2)
                 )
             )
           THEN TRUE
           ELSE FALSE
         END AS can_view
       FROM personal_profiles p
       WHERE LOWER(p.username) = $1
       LIMIT 1`,
      [username, viewerId],
    );

    const profile = result.rows[0] as Profile | undefined;
    if (!profile) return { profile: null, status: 404 };
    if (!profile.can_view) return { profile: null, status: 403 };
    return { profile, status: 200 };
  } catch (error) {
    console.error("Public profile database error:", error);
    return { profile: null, status: 500 };
  }
}

function StatusPage({ title, message }: { title: string; message: string }) {
  return (
    <main className="flex min-h-screen items-center justify-center bg-[#07111f] px-6 text-white">
      <div className="w-full max-w-md rounded-3xl border border-white/10 bg-[#0d1b2d] p-9 text-center">
        <Link href="/" className="text-2xl font-black">
          BLIN9<span className="text-blue-400">.</span>
        </Link>
        <h1 className="mt-8 text-2xl font-bold">{title}</h1>
        <p className="mt-3 leading-7 text-slate-400">{message}</p>
        <Link href="/" className="mt-8 inline-flex rounded-full bg-blue-500 px-6 py-3 text-sm font-semibold text-white transition hover:bg-blue-400">
          Return to Home
        </Link>
      </div>
    </main>
  );
}

function InitialAvatar({ name }: { name: string }) {
  const initials = name.trim().split(/\s+/).slice(0, 2).map((part) => part[0]).join("").toUpperCase();
  return (
    <div className="flex h-28 w-28 items-center justify-center rounded-full border-4 border-[#182b43] bg-gradient-to-br from-blue-500 to-cyan-400 text-3xl font-bold text-white shadow-xl sm:h-32 sm:w-32">
      {initials || "B"}
    </div>
  );
}

export default async function PublicProfilePage({ params }: PageProps) {
  const { username: rawUsername } = await params;
  const username = rawUsername.trim().toLowerCase();

  if (!/^[a-z0-9_]{3,30}$/.test(username)) {
    return <StatusPage title="Invalid username" message="The username format is invalid." />;
  }

  const session = await auth();
  const parsedViewerId = Number(session?.user?.id);
  const viewerId = Number.isSafeInteger(parsedViewerId) && parsedViewerId > 0 ? parsedViewerId : null;
  const { profile, status } = await getProfile(username, viewerId);

  if (status === 404) {
    return <StatusPage title="Profile not found" message="This BLIN9 profile does not exist or may have been removed." />;
  }
  if (status === 403) {
    return <StatusPage title="Profile is private" message="This profile is visible only to its owner or accepted connections." />;
  }
  if (!profile) {
    return <StatusPage title="Unable to load profile" message="Something went wrong while loading this profile. Please try again later." />;
  }

  const socialStatsResult = await db.query(
    `SELECT
       (SELECT COUNT(*)::int FROM feed_follows WHERE target_type='personal' AND target_user_id=$1) AS followers,
       (SELECT COUNT(*)::int FROM feed_follows WHERE target_type='personal' AND follower_user_id=$1) AS following,
       (SELECT COUNT(*)::int FROM feed_posts WHERE author_id=$1 AND publisher_type='personal' AND status='published' AND moderation_status='approved' AND visibility='public') AS posts,
       (SELECT COUNT(*)::int FROM feed_likes l JOIN feed_posts p ON p.id=l.post_id WHERE p.author_id=$1 AND p.publisher_type='personal' AND p.status='published' AND p.visibility='public') AS likes`,
    [profile.user_id],
  ).catch(() => ({ rows: [{ followers: 0, following: 0, posts: 0, likes: 0 }] }));
  const socialStats = socialStatsResult.rows[0] || { followers: 0, following: 0, posts: 0, likes: 0 };

  const displayName = profile.full_name?.trim() || profile.username;
  const location = [profile.city, profile.country].filter(Boolean).join(", ");
  let websiteUrl: string | null = null;

  if (profile.website) {
    try {
      const parsed = new URL(profile.website.startsWith("http") ? profile.website : `https://${profile.website}`);
      if (parsed.protocol === "https:" || parsed.protocol === "http:") websiteUrl = parsed.toString();
    } catch {
      websiteUrl = null;
    }
  }

  const visibilityLabel = profile.visibility === "connections"
    ? "Connections only"
    : profile.visibility === "private" ? "Private profile" : "Public profile";

  return (
    <main className="min-h-screen bg-[#07111f] px-5 py-8 text-white sm:px-8">
      <div className="mx-auto max-w-4xl">
        <header className="mb-10 flex items-center justify-between">
          <Link href="/" className="text-2xl font-black tracking-tight">BLIN9<span className="text-blue-400">.</span></Link>
          <Link href="/connect" className="rounded-full border border-white/10 px-5 py-2 text-sm text-slate-300 transition hover:border-blue-400 hover:text-white">Back to Connect</Link>
        </header>

        <section className="overflow-hidden rounded-3xl border border-white/10 bg-[#0d1b2d] shadow-2xl">
          <div className="h-36 bg-gradient-to-r from-blue-700 via-blue-500 to-cyan-400 sm:h-48" />
          <div className="px-6 pb-9 sm:px-10">
            <div className="-mt-14 mb-6 flex flex-col gap-5 sm:-mt-16 sm:flex-row sm:items-end">
              {profile.avatar_url ? (
                <>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={profile.avatar_url} alt={`${displayName}'s profile`} className="h-28 w-28 rounded-full border-4 border-[#0d1b2d] bg-[#14243a] object-cover sm:h-32 sm:w-32" />
                </>
              ) : <InitialAvatar name={displayName} />}
              <div className="min-w-0 flex-1 pb-1">
                <p className="mb-1 text-xs font-semibold uppercase tracking-[0.2em] text-cyan-400">BLIN9 Personal Profile</p>
                <h1 className="break-words text-3xl font-bold sm:text-4xl">{displayName}</h1>
                <p className="mt-1 text-slate-400">@{profile.username}</p>
              </div>
              <span className="w-fit rounded-full border border-emerald-400/20 bg-emerald-400/10 px-4 py-2 text-xs font-semibold text-emerald-300">{visibilityLabel}</span>
            </div>

            <div className="mb-6 grid grid-cols-2 gap-2 sm:grid-cols-4">
              {([["Posts", socialStats.posts], ["Followers", socialStats.followers], ["Following", socialStats.following], ["Likes received", socialStats.likes]] as const).map(([label, value]) => (
                <div key={label} className="rounded-xl border border-white/10 bg-[#112238] px-3 py-3"><p className="text-lg font-bold text-white">{Number(value).toLocaleString()}</p><p className="mt-1 text-[10px] text-slate-400">{label}</p></div>
              ))}
            </div>
            {profile.headline && <p className="mb-5 max-w-2xl text-lg leading-relaxed text-slate-200">{profile.headline}</p>}
            {profile.bio && (
              <div className="mb-8">
                <h2 className="mb-3 text-sm font-bold uppercase tracking-wider text-slate-400">About</h2>
                <p className="whitespace-pre-wrap leading-7 text-slate-300">{profile.bio}</p>
              </div>
            )}
            <div className="grid gap-4 border-t border-white/10 pt-6 sm:grid-cols-2">
              {location && (
                <div className="rounded-2xl border border-white/5 bg-[#112238] p-4">
                  <p className="mb-1 text-xs uppercase tracking-wider text-slate-500">Location</p>
                  <p className="text-sm font-medium text-slate-200">{location}</p>
                </div>
              )}
              {websiteUrl && (
                <div className="rounded-2xl border border-white/5 bg-[#112238] p-4">
                  <p className="mb-1 text-xs uppercase tracking-wider text-slate-500">Website</p>
                  <a href={websiteUrl} target="_blank" rel="noopener noreferrer" className="break-all text-sm font-medium text-cyan-400 hover:text-cyan-300">{profile.website}</a>
                </div>
              )}
            </div>
          </div>
        </section>
        <PublicProfileFeed userId={profile.user_id} username={profile.username} isOwner={viewerId === profile.user_id} />
        <footer className="py-8 text-center text-xs text-slate-500">BLIN9 — Connect Beyond Boundaries.</footer>
      </div>
    </main>
  );
}
