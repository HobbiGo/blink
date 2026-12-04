
"use client";

import {
  FormEvent,
  useCallback,
  useEffect,
  useState,
} from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";

type AccountType = "personal" | "company";

type Company = {
  id: string;
  company_name: string;
  role?: string;
  membership_status?: string;
  is_active?: boolean;
};

type Profile = {
  full_name: string | null;
  username: string | null;
  avatar_url: string | null;
};

type Destination = {
  type: string;
  company_id?: string | null;
  company_name?: string | null;
};

type FeedPost = {
  id: string | number;
  author_id: number;
  publisher_type: AccountType;
  company_id: string | null;
  title: string | null;
  content: string;
  post_type: string;
  status: string;
  published_at: string | null;
  created_at: string;
  author_name: string | null;
  publisher_company_name: string | null;
  destinations: Destination[];
};

type FeedResponse = {
  success?: boolean;
  posts?: FeedPost[];
  error?: string;
};

type CompaniesResponse = {
  companies?: Company[];
  error?: string;
};

type ProfileResponse = {
  success?: boolean;
  profile?: Profile;
  error?: string;
};

const inputClass =
  "w-full rounded-xl border border-white/10 bg-[#091525] px-4 py-3 text-sm text-white outline-none transition placeholder:text-slate-600 focus:border-blue-500";

function formatDate(value: string | null) {
  if (!value) return "Recently";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return "Recently";
  }

  return new Intl.DateTimeFormat("en", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}

function getInitials(value: string) {
  return (
    value
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((part) => part[0])
      .join("")
      .toUpperCase() || "BL"
  );
}

export default function FeedPage() {
  const router = useRouter();

  const [posts, setPosts] = useState<FeedPost[]>([]);
  const [companies, setCompanies] = useState<Company[]>([]);
  const [profile, setProfile] = useState<Profile | null>(null);

  const [accountType, setAccountType] =
    useState<AccountType>("personal");

  const [activeCompanyId, setActiveCompanyId] =
    useState("");

  const [content, setContent] = useState("");
  const [includePublic, setIncludePublic] = useState(true);
  const [guidelinesAccepted, setGuidelinesAccepted] =
    useState(false);

  const [loading, setLoading] = useState(true);
  const [publishing, setPublishing] = useState(false);
  const [switchingAccount, setSwitchingAccount] =
    useState(false);

  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const activeCompany = companies.find(
    (company) => company.id === activeCompanyId
  );

  const publisherName =
    accountType === "company"
      ? activeCompany?.company_name || "Company Account"
      : profile?.full_name || "Personal Account";

  const authorName =
    profile?.full_name || "BLINK Member";

  const loadFeed = useCallback(async () => {
    const response = await fetch("/api/feed", {
      method: "GET",
      credentials: "same-origin",
      cache: "no-store",
    });

    const data: FeedResponse = await response.json();

    if (response.status === 401) {
      router.replace("/login");
      return;
    }

    if (!response.ok || !data.success) {
      throw new Error(
        data.error || "Unable to load BLINK Feed."
      );
    }

    setPosts(Array.isArray(data.posts) ? data.posts : []);
  }, [router]);

  useEffect(() => {
    let active = true;

    async function initialize() {
      try {
        setLoading(true);
        setError("");

        const [companiesResponse, profileResponse] =
          await Promise.all([
            fetch("/api/companies", {
              credentials: "same-origin",
              cache: "no-store",
            }),
            fetch("/api/profile", {
              credentials: "same-origin",
              cache: "no-store",
            }),
          ]);

        if (
          companiesResponse.status === 401 ||
          profileResponse.status === 401
        ) {
          router.replace("/login");
          return;
        }

        const companiesData: CompaniesResponse =
          await companiesResponse.json();

        const profileData: ProfileResponse =
          await profileResponse.json();

        if (!companiesResponse.ok) {
          throw new Error(
            companiesData.error ||
              "Unable to load company accounts."
          );
        }

        if (!profileResponse.ok) {
          throw new Error(
            profileData.error ||
              "Unable to load your profile."
          );
        }

        if (!active) return;

        const companyList = Array.isArray(
          companiesData.companies
        )
          ? companiesData.companies
          : [];

        setCompanies(companyList);
        setProfile(profileData.profile || null);

        const currentCompany = companyList.find(
          (company) => company.is_active === true
        );

        if (currentCompany) {
          setAccountType("company");
          setActiveCompanyId(currentCompany.id);
        } else {
          setAccountType("personal");
          setActiveCompanyId("");
        }

        const feedResponse = await fetch("/api/feed", {
          credentials: "same-origin",
          cache: "no-store",
        });

        if (feedResponse.status === 401) {
          router.replace("/login");
          return;
        }

        const feedData: FeedResponse =
          await feedResponse.json();

        if (!feedResponse.ok || !feedData.success) {
          throw new Error(
            feedData.error || "Unable to load Feed."
          );
        }

        if (active) {
          setPosts(
            Array.isArray(feedData.posts)
              ? feedData.posts
              : []
          );
        }
      } catch (err) {
        if (active) {
          setError(
            err instanceof Error
              ? err.message
              : "Something went wrong."
          );
        }
      } finally {
        if (active) setLoading(false);
      }
    }

    initialize();

    return () => {
      active = false;
    };
  }, [router]);

  async function switchAccount(value: string) {
    let nextType: AccountType;
    let nextCompanyId: string | null = null;

    if (value === "personal") {
      nextType = "personal";
    } else if (value.startsWith("company:")) {
      nextType = "company";
      nextCompanyId = value.slice("company:".length);
    } else {
      return;
    }

    if (
      nextType === "company" &&
      !companies.some(
        (company) => company.id === nextCompanyId
      )
    ) {
      setError("Company account not found.");
      return;
    }

    try {
      setSwitchingAccount(true);
      setError("");
      setMessage("");

      const response = await fetch("/api/account/switch", {
        method: "POST",
        credentials: "same-origin",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          type: nextType,
          ...(nextCompanyId
            ? { companyId: nextCompanyId }
            : {}),
        }),
      });

      const data = await response.json();

      if (!response.ok || !data.success) {
        throw new Error(
          data.error || "Unable to switch account."
        );
      }

      setAccountType(nextType);
      setActiveCompanyId(nextCompanyId || "");
      setMessage("Account switched successfully.");

      setContent("");
      setGuidelinesAccepted(false);

      await loadFeed();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to switch account."
      );
    } finally {
      setSwitchingAccount(false);
    }
  }

  async function publishPost(
    event: FormEvent<HTMLFormElement>
  ) {
    event.preventDefault();

    const cleanContent = content.trim();

    if (!cleanContent) {
      setError("Please write something before publishing.");
      return;
    }

    if (!guidelinesAccepted) {
      setError(
        "Please read and accept the Community Guidelines."
      );
      return;
    }

    if (
      accountType === "company" &&
      !activeCompanyId
    ) {
      setError("Please select an active company.");
      return;
    }

    const destinations =
      accountType === "company"
        ? [
            "company",
            ...(includePublic ? ["public"] : []),
          ]
        : ["public"];

    try {
      setPublishing(true);
      setError("");
      setMessage("");

      const response = await fetch("/api/feed", {
        method: "POST",
        credentials: "same-origin",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          content: cleanContent,
          publisherType: accountType,
          destinations,
        }),
      });

      const data = await response.json();

      if (!response.ok || !data.success) {
        throw new Error(
          data.error || "Unable to publish your post."
        );
      }

      setContent("");
      setGuidelinesAccepted(false);
      setMessage("Your post has been published.");

      await loadFeed();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to publish your post."
      );
    } finally {
      setPublishing(false);
    }
  }

  async function sharePost(post: FeedPost) {
    const url =
      `${window.location.origin}/feed#post-${post.id}`;

    try {
      await navigator.clipboard.writeText(url);
      setMessage("Post link copied.");
    } catch {
      setError("Unable to copy the post link.");
    }
  }

  if (loading) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-[#070b14] text-white">
        <div className="text-center">
          <div className="mx-auto mb-4 h-10 w-10 animate-spin rounded-full border-2 border-blue-500 border-t-transparent" />
          <p className="text-sm text-slate-400">
            Loading BLINK Feed...
          </p>
        </div>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-[#070b14] text-[#f5f8ff]">
      {/* HEADER */}
      <header className="sticky top-0 z-40 border-b border-white/10 bg-[#070b14]/95 backdrop-blur-xl">
        <div className="mx-auto flex max-w-[1500px] items-center justify-between gap-3 px-4 py-3 md:px-7">
          <Link
            href="/"
            className="flex shrink-0 items-center gap-2 text-xl font-black tracking-tight"
          >
            <span className="grid h-9 w-9 place-items-center rounded-xl border border-blue-400/40 bg-blue-500/10 text-xl text-blue-300">
              ◇
            </span>
            BLINK<span className="text-blue-400">.</span>
          </Link>

          <div className="hidden flex-1 justify-center md:flex">
            <div className="relative w-full max-w-md">
              <span className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-500">
                ⌕
              </span>
              <input
                disabled
                placeholder="Search BLINK (coming soon)"
                className="w-full rounded-full border border-white/10 bg-white/[0.035] py-2.5 pl-10 pr-4 text-sm text-slate-400 outline-none"
              />
            </div>
          </div>

          <div className="flex items-center gap-2">
            <Link
              href="/dashboard"
              className="rounded-xl border border-white/10 px-3 py-2 text-xs font-semibold text-slate-300 transition hover:border-blue-400/40 hover:text-white sm:text-sm"
            >
              Dashboard
            </Link>

            <Link
              href="/account"
              className="grid h-9 w-9 place-items-center rounded-full border border-blue-400/30 bg-blue-500/10 text-sm font-bold text-blue-200"
              aria-label="My account"
            >
              {getInitials(authorName)}
            </Link>
          </div>
        </div>
      </header>

      <nav aria-label="BLINK ecosystem modules" className="border-b border-white/10 bg-[#0a1220] px-4 py-3 lg:hidden">
        <div className="mx-auto flex max-w-[1500px] gap-2 overflow-x-auto pb-1">
          {[
            { name: "Feed", href: "/feed" },
            { name: "Market", href: "/modules/market" },
            { name: "Connect", href: "/modules/connect" },
            { name: "Circle", href: "/modules/circle" },
            { name: "Hub", href: "/modules/hub" },
            { name: "Chat", href: "/modules/chat" },
            { name: "Meet", href: "/modules/meet" },
            { name: "Ads", href: "/modules/ads" },
            { name: "Logistics", href: "/modules/logistics" },
            { name: "Finance", href: "/modules/finance" },
          ].map((item) => (
            <Link key={item.href} href={item.href} className={`shrink-0 rounded-full border px-3 py-2 text-xs font-semibold ${item.href === "/feed" ? "border-blue-400/30 bg-blue-500/10 text-blue-200" : "border-white/10 text-slate-400"}`}>
              {item.name}
            </Link>
          ))}
        </div>
      </nav>

      <div className="mx-auto grid max-w-[1500px] gap-6 px-4 py-6 md:px-7 lg:grid-cols-[230px_minmax(0,1fr)_260px]">
        {/* LEFT SIDEBAR */}
        <aside className="hidden lg:block">
          <div className="sticky top-24 space-y-5">
            <section className="rounded-2xl border border-white/10 bg-[#0c1422] p-4">
              <p className="mb-4 text-[10px] font-extrabold tracking-[0.22em] text-slate-500">
                MAIN MENU
              </p>

              <nav className="space-y-2">
                <Link
                  href="/feed"
                  className="flex items-center gap-3 rounded-xl border border-blue-400/20 bg-blue-500/10 px-3 py-3 text-sm font-semibold text-blue-200"
                >
                  <span>◈</span>
                  BLINK Feed
                </Link>

                <Link
                  href="/dashboard"
                  className="flex items-center gap-3 rounded-xl px-3 py-3 text-sm text-slate-400 transition hover:bg-white/5 hover:text-white"
                >
                  <span>▦</span>
                  Dashboard
                </Link>

                <Link
                  href="/companies"
                  className="flex items-center gap-3 rounded-xl px-3 py-3 text-sm text-slate-400 transition hover:bg-white/5 hover:text-white"
                >
                  <span>◇</span>
                  Companies
                </Link>

                <Link
                  href="/account"
                  className="flex items-center gap-3 rounded-xl px-3 py-3 text-sm text-slate-400 transition hover:bg-white/5 hover:text-white"
                >
                  <span>◎</span>
                  My Profile
                </Link>
              </nav>

              <div className="mb-3 mt-6 px-3 text-[10px] font-extrabold tracking-[0.22em] text-slate-500">
                ECOSYSTEM MODULES
              </div>
              <nav className="grid grid-cols-2 gap-2">
                {[
                  { name: "Market", href: "/modules/market", icon: "◇" },
                  { name: "Connect", href: "/modules/connect", icon: "⌘" },
                  { name: "Circle", href: "/modules/circle", icon: "◎" },
                  { name: "Hub", href: "/modules/hub", icon: "▦" },
                  { name: "Chat", href: "/modules/chat", icon: "◌" },
                  { name: "Meet", href: "/modules/meet", icon: "◉" },
                  { name: "Ads", href: "/modules/ads", icon: "✧" },
                  { name: "Logistics", href: "/modules/logistics", icon: "⇢" },
                  { name: "Finance", href: "/modules/finance", icon: "▤" },
                ].map((item) => (
                  <Link
                    key={item.href}
                    href={item.href}
                    className="flex items-center gap-2 rounded-lg border border-white/5 px-2.5 py-2 text-xs font-medium text-slate-400 transition hover:border-blue-400/30 hover:bg-blue-500/10 hover:text-blue-200"
                  >
                    <span>{item.icon}</span>
                    {item.name}
                  </Link>
                ))}
              </nav>
            </section>

            <section className="rounded-2xl border border-blue-400/15 bg-gradient-to-br from-blue-500/10 to-transparent p-4">
              <p className="text-sm font-bold text-blue-200">
                BLINK Ecosystem
              </p>
              <p className="mt-2 text-xs leading-6 text-slate-400">
                Discover business updates, connect with
                people, and explore opportunities.
              </p>
            </section>
          </div>
        </aside>

        {/* MAIN FEED */}
        <section className="min-w-0">
          <div className="mb-6">
            <p className="text-[10px] font-extrabold tracking-[0.25em] text-blue-400">
              GLOBAL BUSINESS NETWORK
            </p>

            <h1 className="mt-2 text-3xl font-black tracking-tight md:text-4xl">
              BLINK <span className="text-blue-400">Feed.</span>
            </h1>

            <p className="mt-2 text-sm leading-6 text-slate-400">
              Discover updates, insights, and opportunities
              from the BLINK ecosystem.
            </p>
          </div>

          {/* STATUS MESSAGES */}
          {error && (
            <div
              role="alert"
              className="mb-4 rounded-xl border border-red-400/20 bg-red-500/10 p-4 text-sm text-red-300"
            >
              {error}
              <button
                type="button"
                onClick={() => setError("")}
                className="ml-3 font-bold text-red-200"
              >
                Dismiss
              </button>
            </div>
          )}

          {message && (
            <div
              role="status"
              className="mb-4 rounded-xl border border-green-400/20 bg-green-500/10 p-4 text-sm text-green-300"
            >
              {message}
              <button
                type="button"
                onClick={() => setMessage("")}
                className="ml-3 font-bold text-green-200"
              >
                Dismiss
              </button>
            </div>
          )}

          {/* CREATE POST */}
          <section className="mb-6 rounded-2xl border border-white/10 bg-[#0c1422] p-4 shadow-xl shadow-black/10 sm:p-5">
            <div className="mb-4 flex items-center gap-3">
              <div className="grid h-11 w-11 shrink-0 place-items-center rounded-full border border-blue-400/30 bg-blue-500/15 font-bold text-blue-200">
                {getInitials(publisherName)}
              </div>

              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-bold">
                  {publisherName}
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  Create a post on BLINK
                </p>
              </div>
            </div>

            {/* ACCOUNT SELECTOR */}
            <div className="mb-4">
              <label
                htmlFor="publisher-account"
                className="mb-2 block text-xs font-semibold text-slate-400"
              >
                Publishing as
              </label>

              <select
                id="publisher-account"
                value={
                  accountType === "personal"
                    ? "personal"
                    : `company:${activeCompanyId}`
                }
                disabled={switchingAccount || publishing}
                onChange={(event) =>
                  switchAccount(event.target.value)
                }
                className={inputClass}
              >
                <option value="personal">
                  Personal Account
                </option>

                {companies.map((company) => (
                  <option
                    key={company.id}
                    value={`company:${company.id}`}
                  >
                    {company.company_name}
                  </option>
                ))}
              </select>

              <p className="mt-2 text-[11px] text-slate-500">
                {switchingAccount
                  ? "Switching account..."
                  : "Your selected account determines the publishing identity."}
              </p>
            </div>

            <form onSubmit={publishPost}>
              <textarea
                value={content}
                onChange={(event) => {
                  setContent(event.target.value);
                  setError("");
                }}
                maxLength={5000}
                rows={5}
                placeholder="Share an update, insight, or business opportunity..."
                className={`${inputClass} min-h-32 resize-y leading-7`}
              />

              <div className="mt-2 text-right text-[11px] text-slate-500">
                {content.length}/5000
              </div>

              {/* DESTINATIONS */}
              <div className="mt-4 rounded-xl border border-white/10 bg-white/[0.025] p-4">
                <p className="mb-3 text-xs font-bold text-slate-300">
                  Publishing destinations
                </p>

                {accountType === "personal" ? (
                  <div className="flex items-center gap-2 text-xs text-blue-200">
                    <span className="text-blue-400">●</span>
                    Public Feed
                  </div>
                ) : (
                  <div className="space-y-3">
                    <div className="flex items-center gap-2 text-xs text-blue-200">
                      <span className="text-blue-400">●</span>
                      Company Space
                      <span className="ml-auto text-[10px] text-slate-500">
                        Required
                      </span>
                    </div>

                    <label className="flex cursor-pointer items-center gap-2 text-xs text-slate-300">
                      <input
                        type="checkbox"
                        checked={includePublic}
                        onChange={(event) =>
                          setIncludePublic(event.target.checked)
                        }
                        className="h-4 w-4 accent-blue-500"
                      />
                      Also publish to Public Feed
                    </label>
                  </div>
                )}
              </div>

              {/* COMMUNITY GUIDELINES */}
              <div className="mt-4 rounded-xl border border-amber-400/20 bg-amber-500/[0.06] p-4">
                <p className="text-xs font-bold text-amber-200">
                  Community Guidelines
                </p>

                <p className="mt-2 text-xs leading-6 text-slate-400">
                  Do not publish violence, illegal criminal
                  activity, scams, hate or SARA content,
                  harassment, or other harmful or prohibited
                  content. Respect other members and share
                  responsibly.
                </p>

                <label className="mt-3 flex cursor-pointer items-start gap-3 text-xs leading-5 text-slate-300">
                  <input
                    type="checkbox"
                    checked={guidelinesAccepted}
                    onChange={(event) =>
                      setGuidelinesAccepted(event.target.checked)
                    }
                    className="mt-1 h-4 w-4 shrink-0 accent-blue-500"
                  />

                  <span>
                    I have read and agree to follow the
                    BLINK Community Guidelines.
                  </span>
                </label>
              </div>

              <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
                <p className="text-[11px] text-slate-500">
                  Text post · Published immediately
                </p>

                <button
                  type="submit"
                  disabled={
                    publishing ||
                    switchingAccount ||
                    !content.trim() ||
                    !guidelinesAccepted
                  }
                  className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-blue-300/30 bg-gradient-to-r from-blue-600 to-blue-500 px-6 text-sm font-bold text-white shadow-lg shadow-blue-900/20 transition hover:-translate-y-0.5 hover:from-blue-500 hover:to-blue-400 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  {publishing
                    ? "Publishing..."
                    : "Publish Post"}
                  <span>↗</span>
                </button>
              </div>
            </form>
          </section>

          {/* FEED HEADER */}
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h2 className="text-lg font-bold">
                Latest Posts
              </h2>
              <p className="mt-1 text-xs text-slate-500">
                Published updates from your network
              </p>
            </div>

            <button
              type="button"
              onClick={async () => {
                try {
                  setError("");
                  await loadFeed();
                  setMessage("Feed refreshed.");
                } catch (err) {
                  setError(
                    err instanceof Error
                      ? err.message
                      : "Unable to refresh Feed."
                  );
                }
              }}
              className="rounded-xl border border-white/10 px-3 py-2 text-xs font-semibold text-slate-300 transition hover:border-blue-400/40 hover:text-white"
            >
              ↻ Refresh
            </button>
          </div>

          {/* POST LIST */}
          {posts.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-white/15 bg-[#0c1422]/70 px-5 py-14 text-center">
              <div className="mx-auto grid h-14 w-14 place-items-center rounded-2xl border border-blue-400/20 bg-blue-500/10 text-2xl text-blue-300">
                ◈
              </div>

              <h3 className="mt-5 text-lg font-bold">
                Your Feed starts here
              </h3>

              <p className="mx-auto mt-2 max-w-sm text-sm leading-6 text-slate-400">
                There are no published posts available
                yet. Share the first update with the BLINK
                community.
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              {posts.map((post) => {
                const postPublisher =
                  post.publisher_type === "company"
                    ? post.publisher_company_name ||
                      "Company Account"
                    : post.author_name || "BLINK Member";

                const initials = getInitials(postPublisher);

                return (
                  <article
                    id={`post-${post.id}`}
                    key={post.id}
                    className="overflow-hidden rounded-2xl border border-white/10 bg-[#0c1422] transition hover:border-blue-400/20"
                  >
                    <div className="p-4 sm:p-5">
                      {/* POST AUTHOR */}
                      <div className="flex items-start gap-3">
                        <div className="grid h-11 w-11 shrink-0 place-items-center rounded-full border border-blue-400/30 bg-blue-500/10 text-sm font-bold text-blue-200">
                          {initials}
                        </div>

                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <h3 className="truncate text-sm font-bold text-white">
                              {postPublisher}
                            </h3>

                            {post.publisher_type === "company" && (
                              <span className="rounded-md border border-cyan-400/20 bg-cyan-400/10 px-2 py-0.5 text-[9px] font-bold tracking-wide text-cyan-300">
                                COMPANY
                              </span>
                            )}
                          </div>

                          <p className="mt-1 text-[11px] text-slate-500">
                            {post.publisher_type === "company" &&
                            post.author_name
                              ? `Posted by ${post.author_name} · `
                              : ""}
                            {formatDate(
                              post.published_at || post.created_at
                            )}
                          </p>
                        </div>

                        <span className="text-lg text-slate-500">
                          ···
                        </span>
                      </div>

                      {/* POST CONTENT */}
                      <div className="mt-5">
                        {post.title && (
                          <h4 className="mb-2 text-base font-bold text-white">
                            {post.title}
                          </h4>
                        )}

                        <p className="whitespace-pre-wrap break-words text-sm leading-7 text-slate-300">
                          {post.content}
                        </p>
                      </div>

                      {/* DESTINATIONS */}
                      {Array.isArray(post.destinations) &&
                        post.destinations.length > 0 && (
                          <div className="mt-5 flex flex-wrap gap-2">
                            {post.destinations.map(
                              (destination, index) => (
                                <span
                                  key={`${destination.type}-${index}`}
                                  className="rounded-lg border border-white/10 bg-white/[0.035] px-2.5 py-1.5 text-[10px] text-slate-400"
                                >
                                  {destination.type === "public"
                                    ? "◈ Public Feed"
                                    : destination.type === "company"
                                      ? `◇ ${destination.company_name || "Company Space"}`
                                      : destination.type}
                                </span>
                              )
                            )}
                          </div>
                        )}
                    </div>

                    {/* POST ACTIONS */}
                    <div className="flex items-center justify-end border-t border-white/[0.07] px-4 py-3 sm:px-5">
                      <button
                        type="button"
                        onClick={() => sharePost(post)}
                        className="rounded-lg px-3 py-2 text-xs font-semibold text-slate-400 transition hover:bg-white/5 hover:text-blue-300"
                      >
                        ↗ Share
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          )}

          <p className="py-8 text-center text-[10px] tracking-wide text-slate-600">
            BLINK · CONNECT BEYOND BOUNDARIES
          </p>
        </section>

        {/* RIGHT SIDEBAR */}
        <aside className="hidden xl:block">
          <div className="sticky top-24 space-y-5">
            <section className="rounded-2xl border border-white/10 bg-[#0c1422] p-5">
              <p className="text-[10px] font-extrabold tracking-[0.2em] text-slate-500">
                ACTIVE ACCOUNT
              </p>

              <div className="mt-4 flex items-center gap-3">
                <div className="grid h-11 w-11 place-items-center rounded-full border border-blue-400/30 bg-blue-500/10 text-sm font-bold text-blue-200">
                  {getInitials(publisherName)}
                </div>

                <div className="min-w-0">
                  <p className="truncate text-sm font-bold">
                    {publisherName}
                  </p>
                  <p className="mt-1 text-[10px] capitalize text-blue-300">
                    {accountType} account
                  </p>
                </div>
              </div>

              <Link
                href="/account"
                className="mt-4 block rounded-xl border border-white/10 py-2.5 text-center text-xs font-semibold text-slate-300 transition hover:border-blue-400/40 hover:text-white"
              >
                Manage Account
              </Link>
            </section>

            <section className="rounded-2xl border border-white/10 bg-[#0c1422] p-5">
              <p className="text-sm font-bold">
                About BLINK Feed
              </p>

              <p className="mt-2 text-xs leading-6 text-slate-400">
                A global space for business updates,
                professional insights, and opportunities.
              </p>

              <div className="mt-4 border-t border-white/10 pt-4">
                <p className="text-xs text-slate-500">
                  Available publishing formats
                </p>

                <div className="mt-3 flex flex-wrap gap-2">
                  <span className="rounded-lg bg-blue-500/10 px-2.5 py-1.5 text-[10px] text-blue-300">
                    Text
                  </span>
                  <span className="rounded-lg bg-white/5 px-2.5 py-1.5 text-[10px] text-slate-400">
                    Images · Coming next
                  </span>
                  <span className="rounded-lg bg-white/5 px-2.5 py-1.5 text-[10px] text-slate-400">
                    Video · Coming next
                  </span>
                </div>
              </div>
            </section>

            <section className="px-2 text-[10px] leading-5 text-slate-600">
              Respect other members. Share responsibly.
              Follow the BLINK Community Guidelines.
            </section>
          </div>
        </aside>
      </div>

      {/* MOBILE NAVIGATION */}
      <nav className="fixed bottom-0 left-0 right-0 z-40 border-t border-white/10 bg-[#070b14]/95 px-2 pb-[max(8px,env(safe-area-inset-bottom))] pt-2 backdrop-blur-xl lg:hidden">
        <div className="mx-auto grid max-w-xl grid-cols-5 gap-1">
          <Link
            href="/feed"
            className="flex flex-col items-center gap-1 rounded-xl bg-blue-500/10 py-2 text-[10px] font-bold text-blue-300"
          >
            <span className="text-lg">◈</span>
            Feed
          </Link>

          <Link
            href="/dashboard"
            className="flex flex-col items-center gap-1 rounded-xl py-2 text-[10px] text-slate-400"
          >
            <span className="text-lg">◎</span>
            Circle
          </Link>

          <button
            type="button"
            onClick={() =>
              document
                .querySelector("textarea")
                ?.scrollIntoView({
                  behavior: "smooth",
                  block: "center",
                })
            }
            className="flex flex-col items-center gap-1 rounded-xl py-2 text-[10px] text-slate-400"
          >
            <span className="grid h-7 w-7 place-items-center rounded-full bg-blue-600 text-lg text-white">
              +
            </span>
            Create
          </button>

          <Link
            href="/dashboard"
            className="flex flex-col items-center gap-1 rounded-xl py-2 text-[10px] text-slate-400"
          >
            <span className="text-lg">◌</span>
            Chat
          </Link>

          <Link
            href="/account"
            className="flex flex-col items-center gap-1 rounded-xl py-2 text-[10px] text-slate-400"
          >
            <span className="text-lg">◎</span>
            Profile
          </Link>
        </div>
      </nav>

      <div className="h-20 lg:hidden" />
    </main>
  );
}
