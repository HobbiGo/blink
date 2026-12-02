
import { notFound } from "next/navigation";
import Link from "next/link";
import { db } from "@/lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type PageProps = {
  params: Promise<{ username: string }>;
};

type PublicProfile = {
  full_name: string | null;
  username: string;
  avatar_url: string | null;
  headline: string | null;
  bio: string | null;
  country: string | null;
  city: string | null;
  website: string | null;
  visibility: string;
  created_at: Date;
};

async function getPublicProfile(
  username: string
): Promise<PublicProfile | null> {
  const result = await db.query(
    `SELECT
      full_name,
      username,
      avatar_url,
      headline,
      bio,
      country,
      city,
      website,
      visibility,
      created_at
    FROM personal_profiles
    WHERE LOWER(username) = $1
    LIMIT 1`,
    [username]
  );

  const profile = result.rows[0] as PublicProfile | undefined;

  if (!profile || profile.visibility !== "public") {
    return null;
  }

  return profile;
}

function getWebsiteUrl(website: string) {
  if (/^https?:\/\//i.test(website)) {
    return website;
  }

  return `https://${website}`;
}

export default async function PublicProfilePage({
  params,
}: PageProps) {
  const { username: rawUsername } = await params;
  const username = rawUsername.trim().toLowerCase();

  if (!/^[a-z0-9_]{3,30}$/.test(username)) {
    notFound();
  }

  const profile = await getPublicProfile(username);

  if (!profile) {
    notFound();
  }

  const displayName =
    profile.full_name?.trim() || profile.username;

  const location = [profile.city, profile.country]
    .filter(Boolean)
    .join(", ");

  const website = profile.website?.trim()
    ? getWebsiteUrl(profile.website.trim())
    : null;

  const initials = displayName
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0])
    .join("")
    .toUpperCase();

  return (
    <main className="min-h-screen bg-[#07111f] text-white">
      <div className="mx-auto max-w-5xl px-5 py-8 sm:px-8">
        <header className="flex items-center justify-between">
          <Link
            href="/"
            className="text-2xl font-black tracking-tight text-white"
          >
            BLINK<span className="text-blue-400">.</span>
          </Link>

          <Link
            href="/"
            className="rounded-full border border-white/10 px-5 py-2 text-sm text-slate-300 transition hover:border-blue-400 hover:text-white"
          >
            Back to Home
          </Link>
        </header>

        <section className="mt-12 overflow-hidden rounded-3xl border border-white/10 bg-[#0c1a2b] shadow-2xl">
          <div className="h-36 bg-gradient-to-r from-blue-900 via-blue-700 to-cyan-700 sm:h-48" />

          <div className="px-6 pb-8 sm:px-10">
            <div className="-mt-14 flex flex-col gap-5 sm:-mt-16 sm:flex-row sm:items-end">
              <div className="flex h-28 w-28 shrink-0 items-center justify-center overflow-hidden rounded-3xl border-4 border-[#0c1a2b] bg-gradient-to-br from-blue-500 to-cyan-400 text-3xl font-bold text-white sm:h-32 sm:w-32">
                {profile.avatar_url ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={profile.avatar_url}
                    alt={displayName}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  initials || "B"
                )}
              </div>

              <div className="min-w-0 flex-1 pb-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h1 className="text-2xl font-bold sm:text-3xl">
                    {displayName}
                  </h1>

                  <span className="rounded-full border border-emerald-400/20 bg-emerald-400/10 px-3 py-1 text-xs font-medium text-emerald-300">
                    Public Profile
                  </span>
                </div>

                <p className="mt-1 text-sm text-blue-300">
                  @{profile.username}
                </p>

                {profile.headline && (
                  <p className="mt-3 text-sm text-slate-300 sm:text-base">
                    {profile.headline}
                  </p>
                )}
              </div>
            </div>

            <div className="mt-9 grid gap-8 border-t border-white/10 pt-8 md:grid-cols-[1fr_280px]">
              <div>
                <h2 className="text-lg font-semibold">
                  About
                </h2>

                <p className="mt-4 whitespace-pre-wrap text-sm leading-7 text-slate-300">
                  {profile.bio || "No biography added yet."}
                </p>
              </div>

              <aside className="rounded-2xl border border-white/10 bg-[#07111f]/70 p-5">
                <h2 className="text-sm font-semibold text-white">
                  Profile Information
                </h2>

                {location && (
                  <div className="mt-5">
                    <p className="text-xs text-slate-500">
                      LOCATION
                    </p>
                    <p className="mt-1 text-sm text-slate-300">
                      {location}
                    </p>
                  </div>
                )}

                {website && (
                  <div className="mt-5">
                    <p className="text-xs text-slate-500">
                      WEBSITE
                    </p>
                    <a
                      href={website}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="mt-1 block break-all text-sm text-blue-400 hover:text-blue-300"
                    >
                      {profile.website}
                    </a>
                  </div>
                )}

                <div className="mt-5">
                  <p className="text-xs text-slate-500">
                    MEMBER SINCE
                  </p>
                  <p className="mt-1 text-sm text-slate-300">
                    {new Date(profile.created_at).toLocaleDateString(
                      "en-US",
                      {
                        month: "long",
                        year: "numeric",
                        timeZone: "UTC",
                      }
                    )}
                  </p>
                </div>
              </aside>
            </div>
          </div>
        </section>

        <footer className="py-8 text-center text-xs text-slate-500">
          BLINK. — Global Business Ecosystem
          <p className="mt-2">
            Connect Beyond Boundaries.
          </p>
        </footer>
      </div>
    </main>
  );
}
