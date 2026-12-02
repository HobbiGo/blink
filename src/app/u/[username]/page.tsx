
import Link from "next/link";
import { headers } from "next/headers";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Profile = {
  full_name: string | null;
  username: string;
  avatar_url: string | null;
  headline: string | null;
  bio: string | null;
  country: string | null;
  city: string | null;
  website: string | null;
  visibility: string;
  created_at: string;
};

type ApiResponse = {
  success: boolean;
  profile?: Profile;
  error?: string;
};

type PageProps = {
  params: Promise<{ username: string }>;
};

async function getProfile(username: string) {
  try {
    const requestHeaders = await headers();
    const host = requestHeaders.get("x-forwarded-host") || requestHeaders.get("host");
    const protocol = requestHeaders.get("x-forwarded-proto") || "https";

    if (!host) {
      return { profile: null, status: 500 };
    }

    const response = await fetch(
      `${protocol}://${host}/api/public/profile/${encodeURIComponent(username)}`,
      {
        cache: "no-store",
        headers: {
          Accept: "application/json",
        },
      }
    );

    const data: ApiResponse = await response.json();

    if (!response.ok) {
      return { profile: null, status: response.status };
    }

    return {
      profile: data.success ? data.profile ?? null : null,
      status: response.status,
    };
  } catch (error) {
    console.error("Public profile fetch error:", error);
    return { profile: null, status: 500 };
  }
}

function InitialAvatar({ name }: { name: string }) {
  const initials = name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0])
    .join("")
    .toUpperCase();

  return (
    <div className="flex h-28 w-28 items-center justify-center rounded-full border-4 border-[#182b43] bg-gradient-to-br from-blue-500 to-cyan-400 text-3xl font-bold text-white shadow-xl">
      {initials || "B"}
    </div>
  );
}

function StatusPage({
  title,
  message,
}: {
  title: string;
  message: string;
}) {
  return (
    <main className="flex min-h-screen items-center justify-center bg-[#07111f] px-6 text-white">
      <div className="w-full max-w-md rounded-3xl border border-white/10 bg-[#0d1b2d] p-9 text-center">
        <Link href="/" className="text-2xl font-black">
          BLINK<span className="text-blue-400">.</span>
        </Link>

        <h1 className="mt-8 text-2xl font-bold">{title}</h1>
        <p className="mt-3 leading-7 text-slate-400">{message}</p>

        <Link
          href="/"
          className="mt-8 inline-flex rounded-full bg-blue-500 px-6 py-3 text-sm font-semibold text-white transition hover:bg-blue-400"
        >
          Return to Home
        </Link>
      </div>
    </main>
  );
}

export default async function PublicProfilePage({ params }: PageProps) {
  const { username: rawUsername } = await params;
  const username = rawUsername.trim().toLowerCase();

  if (!/^[a-z0-9_]{3,30}$/.test(username)) {
    return (
      <StatusPage
        title="Invalid username"
        message="The username format is invalid."
      />
    );
  }

  const { profile, status } = await getProfile(username);

  if (status === 404) {
    return (
      <StatusPage
        title="Profile not found"
        message="This BLINK profile does not exist or may have been removed."
      />
    );
  }

  if (status === 403) {
    return (
      <StatusPage
        title="Profile is private"
        message="This profile is not publicly available."
      />
    );
  }

  if (!profile) {
    return (
      <StatusPage
        title="Unable to load profile"
        message="Something went wrong while loading this profile. Please try again later."
      />
    );
  }

  const displayName = profile.full_name?.trim() || profile.username;
  const location = [profile.city, profile.country]
    .filter(Boolean)
    .join(", ");

  let websiteUrl: string | null = null;

  if (profile.website) {
    try {
      const parsed = new URL(
        profile.website.startsWith("http")
          ? profile.website
          : `https://${profile.website}`
      );

      if (parsed.protocol === "https:" || parsed.protocol === "http:") {
        websiteUrl = parsed.toString();
      }
    } catch {
      websiteUrl = null;
    }
  }

  return (
    <main className="min-h-screen bg-[#07111f] px-5 py-8 text-white sm:px-8">
      <div className="mx-auto max-w-4xl">
        <header className="mb-10 flex items-center justify-between">
          <Link href="/" className="text-2xl font-black tracking-tight">
            BLINK<span className="text-blue-400">.</span>
          </Link>

          <Link
            href="/"
            className="rounded-full border border-white/10 px-5 py-2 text-sm text-slate-300 transition hover:border-blue-400 hover:text-white"
          >
            Back to BLINK
          </Link>
        </header>

        <section className="overflow-hidden rounded-3xl border border-white/10 bg-[#0d1b2d] shadow-2xl">
          <div className="h-36 bg-gradient-to-r from-blue-700 via-blue-500 to-cyan-400 sm:h-48" />

          <div className="px-6 pb-9 sm:px-10">
            <div className="-mt-14 mb-6 flex flex-col gap-5 sm:-mt-16 sm:flex-row sm:items-end">
              {profile.avatar_url ? (
                <img
                  src={profile.avatar_url}
                  alt={`${displayName}'s profile`}
                  className="h-28 w-28 rounded-full border-4 border-[#0d1b2d] bg-[#14243a] object-cover sm:h-32 sm:w-32"
                />
              ) : (
                <InitialAvatar name={displayName} />
              )}

              <div className="min-w-0 flex-1 pb-1">
                <p className="mb-1 text-xs font-semibold uppercase tracking-[0.2em] text-cyan-400">
                  BLINK Personal Profile
                </p>

                <h1 className="break-words text-3xl font-bold sm:text-4xl">
                  {displayName}
                </h1>

                <p className="mt-1 text-slate-400">
                  @{profile.username}
                </p>
              </div>

              <span className="w-fit rounded-full border border-emerald-400/20 bg-emerald-400/10 px-4 py-2 text-xs font-semibold text-emerald-300">
                Public Profile
              </span>
            </div>

            {profile.headline && (
              <p className="mb-5 max-w-2xl text-lg leading-relaxed text-slate-200">
                {profile.headline}
              </p>
            )}

            {profile.bio && (
              <div className="mb-8">
                <h2 className="mb-3 text-sm font-bold uppercase tracking-wider text-slate-400">
                  About
                </h2>

                <p className="whitespace-pre-wrap leading-7 text-slate-300">
                  {profile.bio}
                </p>
              </div>
            )}

            <div className="grid gap-4 border-t border-white/10 pt-6 sm:grid-cols-2">
              {location && (
                <div className="rounded-2xl border border-white/5 bg-[#112238] p-4">
                  <p className="mb-1 text-xs uppercase tracking-wider text-slate-500">
                    Location
                  </p>
                  <p className="text-sm font-medium text-slate-200">
                    {location}
                  </p>
                </div>
              )}

              {websiteUrl && (
                <div className="rounded-2xl border border-white/5 bg-[#112238] p-4">
                  <p className="mb-1 text-xs uppercase tracking-wider text-slate-500">
                    Website
                  </p>
                  <a
                    href={websiteUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="break-all text-sm font-medium text-cyan-400 hover:text-cyan-300"
                  >
                    {profile.website}
                  </a>
                </div>
              )}
            </div>
          </div>
        </section>

        <footer className="py-8 text-center text-xs text-slate-500">
          BLINK — Connect Beyond Boundaries.
        </footer>
      </div>
    </main>
  );
}
