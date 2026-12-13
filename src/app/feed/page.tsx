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
type FeedTab = "for-you" | "following" | "clips" | "live";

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

// Modul ekosistem TANPA Market, Circle, dan Hub
const ECOSYSTEM_MODULES = [
  { name: "Connect", href: "/modules/connect", icon: "⌘" },
  { name: "Chat", href: "/modules/chat", icon: "◌" },
  { name: "Meet", href: "/modules/meet", icon: "◉" },
  { name: "Ads", href: "/modules/ads", icon: "✧" },
  { name: "Logistics", href: "/modules/logistics", icon: "⇢" },
  { name: "Finance", href: "/modules/finance", icon: "▤" },
];

const inputClass =
  "w-full rounded-xl border border-white/10 bg-[#091525] px-4 py-3 text-sm text-white outline-none transition placeholder:text-slate-600 focus:border-blue-500";

function formatDate(value: string | null) {
  if (!value) return "Recently";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Recently";

  return new Intl.DateTimeFormat("id-ID", {
    day: "numeric",
    month: "short",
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

  const [activeTab, setActiveTab] = useState<FeedTab>("for-you");
  const [expandedPostIds, setExpandedPostIds] = useState<Record<string, boolean>>({});
  const [isComposerOpen, setIsComposerOpen] = useState(false);

  const [accountType, setAccountType] = useState<AccountType>("personal");
  const [activeCompanyId, setActiveCompanyId] = useState("");

  const [content, setContent] = useState("");
  const [includePublic, setIncludePublic] = useState(true);
  const [guidelinesAccepted, setGuidelinesAccepted] = useState(false);

  const [loading, setLoading] = useState(true);
  const [publishing, setPublishing] = useState(false);
  const [switchingAccount, setSwitchingAccount] = useState(false);

  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const activeCompany = companies.find(
    (company) => company.id === activeCompanyId
  );

  const publisherName =
    accountType === "company"
      ? activeCompany?.company_name || "Company Account"
      : profile?.full_name || "Personal Account";

  const authorName = profile?.full_name || "BLINK Member";

  const loadFeed = useCallback(
    async (tab: FeedTab = activeTab) => {
      const query = tab !== "for-you" ? `?tab=${encodeURIComponent(tab)}` : "";
      const response = await fetch(`/api/feed${query}`, {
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
        throw new Error(data.error || "Unable to load BLINK Feed.");
      }

      setPosts(Array.isArray(data.posts) ? data.posts : []);
    },
    [activeTab, router]
  );

  useEffect(() => {
    let active = true;

    async function initialize() {
      try {
        setLoading(true);
        setError("");

        const [companiesResponse, profileResponse] = await Promise.all([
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

        const companiesData: CompaniesResponse = await companiesResponse.json();
        const profileData: ProfileResponse = await profileResponse.json();

        if (!companiesResponse.ok) {
          throw new Error(
            companiesData.error || "Unable to load company accounts."
          );
        }

        if (!profileResponse.ok) {
          throw new Error(profileData.error || "Unable to load your profile.");
        }

        if (!active) return;

        const companyList = Array.isArray(companiesData.companies)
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

        const feedData: FeedResponse = await feedResponse.json();

        if (!feedResponse.ok || !feedData.success) {
          throw new Error(feedData.error || "Unable to load Feed.");
        }

        if (active) {
          setPosts(Array.isArray(feedData.posts) ? feedData.posts : []);
        }
      } catch (err) {
        if (active) {
          setError(
            err instanceof Error ? err.message : "Something went wrong."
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

  async function handleTabChange(nextTab: FeedTab) {
    if (nextTab === "live") {
      router.push("/live");
      return;
    }
    if (nextTab === "clips") {
      router.push("/clips");
      return;
    }

    setActiveTab(nextTab);
    try {
      setError("");
      await loadFeed(nextTab);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to switch feed tab."
      );
    }
  }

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
      !companies.some((company) => company.id === nextCompanyId)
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
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          type: nextType,
          ...(nextCompanyId ? { companyId: nextCompanyId } : {}),
        }),
      });

      const data = await response.json();

      if (!response.ok || !data.success) {
        throw new Error(data.error || "Unable to switch account.");
      }

      setAccountType(nextType);
      setActiveCompanyId(nextCompanyId || "");
      setMessage("Account switched.");
      setContent("");
      setGuidelinesAccepted(false);

      await loadFeed();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to switch account."
      );
    } finally {
      setSwitchingAccount(false);
    }
  }

  async function publishPost(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const cleanContent = content.trim();
    if (!cleanContent) {
      setError("Please write something before publishing.");
      return;
    }

    if (!guidelinesAccepted) {
      setError("Please read and accept the Community Guidelines.");
      return;
    }

    if (accountType === "company" && !activeCompanyId) {
      setError("Please select an active company.");
      return;
    }

    const destinations =
      accountType === "company"
        ? ["company", ...(includePublic ? ["public"] : [])]
        : ["public"];

    try {
      setPublishing(true);
      setError("");
      setMessage("");

      const response = await fetch("/api/feed", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          content: cleanContent,
          publisherType: accountType,
          destinations,
        }),
      });

      const data = await response.json();

      if (!response.ok || !data.success) {
        throw new Error(data.error || "Unable to publish your post.");
      }

      setContent("");
      setGuidelinesAccepted(false);
      setIsComposerOpen(false);
      setMessage("Post published.");

      await loadFeed();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to publish your post."
      );
    } finally {
      setPublishing(false);
    }
  }

  async function sharePost(post: FeedPost) {
    const url = `${window.location.origin}/feed#post-${post.id}`;
    try {
      await navigator.clipboard.writeText(url);
      setMessage("Post link copied.");
    } catch {
      setError("Unable to copy the post link.");
    }
  }

  function toggleExpand(postId: string | number) {
    const key = String(postId);
    setExpandedPostIds((prev) => ({ ...prev, [key]: !prev[key] }));
  }

  if (loading) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-[#040812] text-white">
        <div className="text-center">
          <div className="mx-auto mb-3 h-9 w-9 animate-spin rounded-full border-2 border-blue-500 border-t-transparent" />
          <p className="text-xs tracking-wide text-slate-400">
            Loading BLINK...
          </p>
        </div>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-[#040812] text-[#f5f8ff]">
      {/* =========================================================
          1. MOBILE TIKTOK-STYLE VERTICAL FEED (< lg)
      ========================================================= */}
      <div className="relative h-[100dvh] w-full overflow-hidden bg-[#040812] lg:hidden">
        {/* TOP FLOATING HEADER (Logo + Tabs + Quick Icons) */}
        <header className="pointer-events-none fixed inset-x-0 top-0 z-30 bg-gradient-to-b from-[#040812]/90 via-[#040812]/55 to-transparent px-4 pb-4 pt-[max(12px,env(safe-area-inset-top))]">
          <div className="pointer-events-auto flex items-center justify-between gap-2">
            <Link
              href="/"
              className="text-base font-black tracking-tight text-white"
            >
              BLINK<span className="text-blue-400">.</span>
            </Link>

            {/* TikTok-style Top Center Tabs */}
            <div className="flex items-center gap-3 text-xs font-bold">
              {(
                [
                  { id: "following", label: "Following" },
                  { id: "for-you", label: "For You" },
                  { id: "clips", label: "Clips" },
                  { id: "live", label: "Live" },
                ] as { id: FeedTab; label: string }[]
              ).map((tab) => {
                const isActive = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => handleTabChange(tab.id)}
                    className={`relative py-1 transition ${
                      isActive
                        ? "text-white"
                        : "text-white/55 hover:text-white/85"
                    }`}
                  >
                    {tab.label}
                    {isActive && (
                      <span className="absolute inset-x-1 -bottom-0.5 h-0.5 rounded-full bg-blue-400" />
                    )}
                  </button>
                );
              })}
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                aria-label="Refresh feed"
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
                className="grid h-8 w-8 place-items-center rounded-full bg-white/10 text-xs text-white backdrop-blur"
              >
                ↻
              </button>
              <Link
                href="/account"
                aria-label="My account"
                className="grid h-8 w-8 place-items-center rounded-full border border-blue-400/40 bg-blue-500/20 text-xs font-bold text-blue-200"
              >
                {getInitials(authorName)}
              </Link>
            </div>
          </div>

          {/* Toast Alert / Status */}
          {(error || message) && (
            <div className="pointer-events-auto mt-2 flex items-center justify-between rounded-xl border border-white/15 bg-[#0b1528]/95 px-3 py-2 text-xs backdrop-blur">
              <span className={error ? "text-red-300" : "text-emerald-300"}>
                {error || message}
              </span>
              <button
                type="button"
                onClick={() => {
                  setError("");
                  setMessage("");
                }}
                className="ml-2 font-bold text-white/70"
              >
                ✕
              </button>
            </div>
          )}
        </header>

        {/* FULL-SCREEN VERTICAL SNAP FEED */}
        {posts.length === 0 ? (
          <div className="flex h-full flex-col items-center justify-center px-6 text-center">
            <div className="grid h-14 w-14 place-items-center rounded-2xl border border-blue-400/30 bg-blue-500/10 text-2xl text-blue-300">
              ◈
            </div>
            <h2 className="mt-4 text-lg font-bold">Your Feed starts here</h2>
            <p className="mt-1.5 max-w-xs text-xs leading-5 text-slate-400">
              Belum ada postingan. Tekan tombol + di bawah untuk membuat post
              pertama Anda.
            </p>
            <button
              type="button"
              onClick={() => setIsComposerOpen(true)}
              className="mt-5 rounded-full bg-blue-600 px-5 py-2.5 text-xs font-bold text-white"
            >
              + Create Post
            </button>
          </div>
        ) : (
          <div className="h-full w-full snap-y snap-mandatory overflow-y-scroll">
            {posts.map((post) => {
              const postPublisher =
                post.publisher_type === "company"
                  ? post.publisher_company_name || "Company Account"
                  : post.author_name || "BLINK Member";
              const initials = getInitials(postPublisher);
              const isExpanded = Boolean(expandedPostIds[String(post.id)]);
              const isLongText = post.content.length > 140;

              return (
                <article
                  id={`post-${post.id}`}
                  key={post.id}
                  className="relative flex h-[100dvh] w-full snap-start flex-col justify-between bg-gradient-to-b from-[#071124] via-[#091730] to-[#030711] px-4 pb-24 pt-20"
                >
                  {/* CENTER STAGE: Kartu Visual/Teks Fokus Utama */}
                  <div className="my-auto flex max-h-[60dvh] flex-col justify-center overflow-y-auto rounded-3xl border border-white/10 bg-[#0b162c]/85 p-5 shadow-2xl backdrop-blur-sm">
                    {post.title && (
                      <h3 className="mb-2.5 text-lg font-extrabold leading-snug text-white">
                        {post.title}
                      </h3>
                    )}

                    <p
                      className={`whitespace-pre-wrap break-words text-[15px] leading-relaxed text-slate-100 ${
                        !isExpanded && isLongText ? "line-clamp-6" : ""
                      }`}
                    >
                      {post.content}
                    </p>

                    {isLongText && (
                      <button
                        type="button"
                        onClick={() => toggleExpand(post.id)}
                        className="mt-2 self-start text-xs font-bold text-blue-400"
                      >
                        {isExpanded ? "Ringkas" : "...selengkapnya"}
                      </button>
                    )}
                  </div>

                  {/* BOTTOM OVERLAY: Info Kreator (Kiri) & Tombol Aksi (Kanan) */}
                  <div className="mt-3 flex items-end justify-between gap-3">
                    {/* Left: Creator Meta */}
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-white truncate text-sm">
                          @{postPublisher}
                        </span>
                        {post.publisher_type === "company" && (
                          <span className="rounded bg-cyan-500/20 px-1.5 py-0.5 text-[9px] font-bold text-cyan-300">
                            COMPANY
                          </span>
                        )}
                      </div>

                      <p className="mt-0.5 text-[11px] text-slate-400">
                        {formatDate(post.published_at || post.created_at)}
                      </p>

                      {Array.isArray(post.destinations) &&
                        post.destinations.length > 0 && (
                          <div className="mt-2 flex flex-wrap gap-1.5">
                            {post.destinations.map((dest, idx) => (
                              <span
                                key={`${dest.type}-${idx}`}
                                className="rounded-full bg-white/10 px-2.5 py-0.5 text-[10px] text-slate-300"
                              >
                                {dest.type === "public"
                                  ? "Public"
                                  : dest.company_name || "Company"}
                              </span>
                            ))}
                          </div>
                        )}
                    </div>

                    {/* Right: TikTok-style Vertical Action Rail */}
                    <div className="flex shrink-0 flex-col items-center gap-4">
                      <div className="relative">
                        <div className="grid h-11 w-11 place-items-center rounded-full border-2 border-blue-400 bg-[#0d1c36] text-xs font-extrabold text-white">
                          {initials}
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => sharePost(post)}
                        className="flex flex-col items-center gap-1 text-white/90 active:scale-95"
                      >
                        <span className="grid h-10 w-10 place-items-center rounded-full bg-white/10 text-base backdrop-blur">
                          ↗
                        </span>
                        <span className="text-[10px] font-semibold">Share</span>
                      </button>

                      <Link
                        href="/creator-studio"
                        className="flex flex-col items-center gap-1 text-white/90"
                      >
                        <span className="grid h-10 w-10 place-items-center rounded-full bg-white/10 text-base backdrop-blur">
                          🎬
                        </span>
                        <span className="text-[10px] font-semibold">Studio</span>
                      </Link>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}

        {/* MOBILE BOTTOM BAR (5 Menu Utama Sesuai Blueprint) */}
        <nav className="fixed inset-x-0 bottom-0 z-30 border-t border-white/10 bg-[#040812]/95 px-2 pb-[max(8px,env(safe-area-inset-bottom))] pt-2 backdrop-blur-xl">
          <div className="mx-auto grid max-w-md grid-cols-5 items-center">
            <button
              type="button"
              onClick={() => handleTabChange("for-you")}
              className="flex flex-col items-center gap-1 py-1 text-[10px] font-bold text-blue-400"
            >
              <span className="text-base">◈</span>
              Feed
            </button>

            <Link
              href="/dashboard"
              className="flex flex-col items-center gap-1 py-1 text-[10px] text-slate-400"
            >
              <span className="text-base">⌕</span>
              Discover
            </Link>

            <button
              type="button"
              aria-label="Create post"
              onClick={() => setIsComposerOpen(true)}
              className="mx-auto flex h-10 w-12 items-center justify-center rounded-xl bg-gradient-to-r from-blue-600 to-cyan-500 text-xl font-black text-white shadow-lg shadow-blue-600/30 active:scale-95"
            >
              +
            </button>

            <Link
              href="/clips"
              className="flex flex-col items-center gap-1 py-1 text-[10px] text-slate-400"
            >
              <span className="text-base">▶</span>
              Clips
            </Link>

            <Link
              href="/account"
              className="flex flex-col items-center gap-1 py-1 text-[10px] text-slate-400"
            >
              <span className="text-base">◎</span>
              Profile
            </Link>
          </div>
        </nav>

        {/* MOBILE COMPOSER BOTTOM-SHEET MODAL */}
        {isComposerOpen && (
          <div className="fixed inset-0 z-50 flex flex-col justify-end bg-black/75 backdrop-blur-sm">
            <div className="max-h-[90dvh] overflow-y-auto rounded-t-3xl border-t border-white/15 bg-[#0b1322] p-5 pb-[max(20px,env(safe-area-inset-bottom))]">
              <div className="mb-4 flex items-center justify-between">
                <div>
                  <h2 className="text-base font-extrabold text-white">
                    Create Post
                  </h2>
                  <p className="text-[11px] text-slate-400">
                    Publishing as {publisherName}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setIsComposerOpen(false)}
                  className="grid h-8 w-8 place-items-center rounded-full bg-white/10 text-sm text-slate-300"
                >
                  ✕
                </button>
              </div>

              {/* Shortcut ke Creator Studio untuk Media/Video */}
              <div className="mb-4 flex items-center justify-between rounded-xl border border-blue-400/20 bg-blue-500/10 px-3.5 py-2.5 text-xs">
                <span className="text-blue-200">
                  Ingin upload Foto / Video / Live?
                </span>
                <Link
                  href="/creator-studio"
                  className="font-bold text-blue-400 underline"
                >
                  Buka Studio →
                </Link>
              </div>

              <form onSubmit={publishPost} className="space-y-3">
                <div>
                  <label
                    htmlFor="mobile-publisher-account"
                    className="mb-1.5 block text-xs font-semibold text-slate-400"
                  >
                    Account
                  </label>
                  <select
                    id="mobile-publisher-account"
                    value={
                      accountType === "personal"
                        ? "personal"
                        : `company:${activeCompanyId}`
                    }
                    disabled={switchingAccount || publishing}
                    onChange={(e) => switchAccount(e.target.value)}
                    className={inputClass}
                  >
                    <option value="personal">Personal Account</option>
                    {companies.map((company) => (
                      <option key={company.id} value={`company:${company.id}`}>
                        {company.company_name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <textarea
                    value={content}
                    onChange={(e) => {
                      setContent(e.target.value);
                      setError("");
                    }}
                    maxLength={5000}
                    rows={4}
                    placeholder="Tulis update, insight, atau peluang bisnis..."
                    className={`${inputClass} resize-none`}
                  />
                  <div className="mt-1 text-right text-[10px] text-slate-500">
                    {content.length}/5000
                  </div>
                </div>

                {accountType === "company" && (
                  <label className="flex cursor-pointer items-center gap-2 rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2.5 text-xs text-slate-300">
                    <input
                      type="checkbox"
                      checked={includePublic}
                      onChange={(e) => setIncludePublic(e.target.checked)}
                      className="h-4 w-4 accent-blue-500"
                    />
                    Also publish to Public Feed
                  </label>
                )}

                <label className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-amber-400/20 bg-amber-500/[0.06] p-3 text-[11px] leading-4 text-slate-300">
                  <input
                    type="checkbox"
                    checked={guidelinesAccepted}
                    onChange={(e) => setGuidelinesAccepted(e.target.checked)}
                    className="mt-0.5 h-4 w-4 shrink-0 accent-blue-500"
                  />
                  <span>
                    Saya menyetujui BLINK Community Guidelines (bebas scam,
                    SARA, kekerasan, & konten ilegal).
                  </span>
                </label>

                <button
                  type="submit"
                  disabled={
                    publishing ||
                    switchingAccount ||
                    !content.trim() ||
                    !guidelinesAccepted
                  }
                  className="w-full rounded-xl bg-blue-600 py-3 text-sm font-bold text-white transition hover:bg-blue-500 disabled:opacity-40"
                >
                  {publishing ? "Publishing..." : "Publish Now ↗"}
                </button>
              </form>
            </div>
          </div>
        )}
      </div>

      {/* =========================================================
          2. DESKTOP LAYOUT (>= lg) - DIPERTAHANKAN & TANPA MARKET/CIRCLE/HUB
      ========================================================= */}
      <div className="hidden lg:block">
        <header className="sticky top-0 z-40 border-b border-white/10 bg-[#070b14]/95 backdrop-blur-xl">
          <div className="mx-auto flex max-w-[1500px] items-center justify-between gap-3 px-7 py-3">
            <Link
              href="/"
              className="flex shrink-0 items-center gap-2 text-xl font-black tracking-tight"
            >
              <span className="grid h-9 w-9 place-items-center rounded-xl border border-blue-400/40 bg-blue-500/10 text-xl text-blue-300">
                ◇
              </span>
              BLINK<span className="text-blue-400">.</span>
            </Link>

            <div className="flex items-center gap-2">
              <Link
                href="/creator-studio"
                className="rounded-xl border border-blue-400/30 bg-blue-500/10 px-3.5 py-2 text-xs font-semibold text-blue-200 transition hover:bg-blue-500/20"
              >
                + Creator Studio
              </Link>
              <Link
                href="/live"
                className="rounded-xl border border-rose-400/30 bg-rose-500/10 px-3.5 py-2 text-xs font-semibold text-rose-200 transition hover:bg-rose-500/20"
              >
                ● Go Live
              </Link>
              <Link
                href="/dashboard"
                className="rounded-xl border border-white/10 px-3.5 py-2 text-xs font-semibold text-slate-300 transition hover:border-blue-400/40 hover:text-white"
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

        <div className="mx-auto grid max-w-[1500px] gap-6 px-7 py-6 lg:grid-cols-[230px_minmax(0,1fr)_260px]">
          {/* LEFT SIDEBAR */}
          <aside>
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
                    href="/clips"
                    className="flex items-center gap-3 rounded-xl px-3 py-3 text-sm text-slate-400 transition hover:bg-white/5 hover:text-white"
                  >
                    <span>▶</span>
                    Clips
                  </Link>
                  <Link
                    href="/live"
                    className="flex items-center gap-3 rounded-xl px-3 py-3 text-sm text-slate-400 transition hover:bg-white/5 hover:text-white"
                  >
                    <span>●</span>
                    Live Studio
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
                  {ECOSYSTEM_MODULES.map((item) => (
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
            </div>
          </aside>

          {/* CENTER DESKTOP FEED */}
          <section className="min-w-0">
            <div className="mb-6">
              <p className="text-[10px] font-extrabold tracking-[0.25em] text-blue-400">
                GLOBAL BUSINESS NETWORK
              </p>
              <h1 className="mt-2 text-4xl font-black tracking-tight">
                BLINK <span className="text-blue-400">Feed.</span>
              </h1>
            </div>

            {error && (
              <div
                role="alert"
                className="mb-4 rounded-xl border border-red-400/20 bg-red-500/10 p-4 text-sm text-red-300"
              >
                {error}
              </div>
            )}

            {message && (
              <div
                role="status"
                className="mb-4 rounded-xl border border-green-400/20 bg-green-500/10 p-4 text-sm text-green-300"
              >
                {message}
              </div>
            )}

            {/* CREATE POST DESKTOP */}
            <section className="mb-6 rounded-2xl border border-white/10 bg-[#0c1422] p-5">
              <div className="mb-4 flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className="grid h-11 w-11 place-items-center rounded-full border border-blue-400/30 bg-blue-500/15 font-bold text-blue-200">
                    {getInitials(publisherName)}
                  </div>
                  <div>
                    <p className="text-sm font-bold">{publisherName}</p>
                    <p className="text-xs text-slate-500">
                      Create a post on BLINK
                    </p>
                  </div>
                </div>

                <Link
                  href="/creator-studio"
                  className="rounded-xl border border-blue-400/30 bg-blue-500/10 px-3 py-2 text-xs font-semibold text-blue-200 hover:bg-blue-500/20"
                >
                  Media / Video Upload →
                </Link>
              </div>

              <div className="mb-4">
                <select
                  aria-label="Publishing as"
                  value={
                    accountType === "personal"
                      ? "personal"
                      : `company:${activeCompanyId}`
                  }
                  disabled={switchingAccount || publishing}
                  onChange={(e) => switchAccount(e.target.value)}
                  className={inputClass}
                >
                  <option value="personal">Personal Account</option>
                  {companies.map((company) => (
                    <option key={company.id} value={`company:${company.id}`}>
                      {company.company_name}
                    </option>
                  ))}
                </select>
              </div>

              <form onSubmit={publishPost}>
                <textarea
                  value={content}
                  onChange={(e) => {
                    setContent(e.target.value);
                    setError("");
                  }}
                  maxLength={5000}
                  rows={4}
                  placeholder="Share an update, insight, or business opportunity..."
                  className={`${inputClass} min-h-28 resize-y leading-7`}
                />

                {accountType === "company" && (
                  <label className="mt-3 flex cursor-pointer items-center gap-2 text-xs text-slate-300">
                    <input
                      type="checkbox"
                      checked={includePublic}
                      onChange={(e) => setIncludePublic(e.target.checked)}
                      className="h-4 w-4 accent-blue-500"
                    />
                    Also publish to Public Feed
                  </label>
                )}

                <label className="mt-3 flex cursor-pointer items-start gap-2.5 text-xs text-slate-300">
                  <input
                    type="checkbox"
                    checked={guidelinesAccepted}
                    onChange={(e) => setGuidelinesAccepted(e.target.checked)}
                    className="mt-0.5 h-4 w-4 accent-blue-500"
                  />
                  <span>
                    I have read and agree to follow the BLINK Community
                    Guidelines.
                  </span>
                </label>

                <div className="mt-4 flex items-center justify-between">
                  <span className="text-xs text-slate-500">
                    {content.length}/5000
                  </span>
                  <button
                    type="submit"
                    disabled={
                      publishing ||
                      switchingAccount ||
                      !content.trim() ||
                      !guidelinesAccepted
                    }
                    className="rounded-xl bg-blue-600 px-6 py-2.5 text-sm font-bold text-white transition hover:bg-blue-500 disabled:opacity-40"
                  >
                    {publishing ? "Publishing..." : "Publish Post ↗"}
                  </button>
                </div>
              </form>
            </section>

            {/* FEED LIST DESKTOP */}
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-lg font-bold">Latest Posts</h2>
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
                className="rounded-xl border border-white/10 px-3 py-2 text-xs font-semibold text-slate-300 hover:border-blue-400/40"
              >
                ↻ Refresh
              </button>
            </div>

            <div className="space-y-4">
              {posts.map((post) => {
                const postPublisher =
                  post.publisher_type === "company"
                    ? post.publisher_company_name || "Company Account"
                    : post.author_name || "BLINK Member";
                return (
                  <article
                    key={post.id}
                    className="rounded-2xl border border-white/10 bg-[#0c1422] p-5"
                  >
                    <div className="flex items-center gap-3">
                      <div className="grid h-10 w-10 place-items-center rounded-full border border-blue-400/30 bg-blue-500/10 text-xs font-bold text-blue-200">
                        {getInitials(postPublisher)}
                      </div>
                      <div>
                        <h3 className="text-sm font-bold text-white">
                          {postPublisher}
                        </h3>
                        <p className="text-[11px] text-slate-500">
                          {formatDate(post.published_at || post.created_at)}
                        </p>
                      </div>
                    </div>

                    {post.title && (
                      <h4 className="mt-4 text-base font-bold text-white">
                        {post.title}
                      </h4>
                    )}
                    <p className="mt-3 whitespace-pre-wrap break-words text-sm leading-7 text-slate-300">
                      {post.content}
                    </p>

                    <div className="mt-4 flex justify-end border-t border-white/[0.07] pt-3">
                      <button
                        type="button"
                        onClick={() => sharePost(post)}
                        className="text-xs font-semibold text-slate-400 hover:text-blue-300"
                      >
                        ↗ Share
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          </section>

          {/* RIGHT SIDEBAR */}
          <aside className="hidden xl:block">
            <div className="sticky top-24 space-y-5">
              <section className="rounded-2xl border border-white/10 bg-[#0c1422] p-5">
                <p className="text-[10px] font-extrabold tracking-[0.2em] text-slate-500">
                  ACTIVE ACCOUNT
                </p>
                <p className="mt-3 truncate text-sm font-bold">
                  {publisherName}
                </p>
                <p className="mt-1 text-xs capitalize text-blue-300">
                  {accountType} account
                </p>
                <Link
                  href="/account"
                  className="mt-4 block rounded-xl border border-white/10 py-2.5 text-center text-xs font-semibold text-slate-300 hover:border-blue-400/40"
                >
                  Manage Account
                </Link>
              </section>
            </div>
          </aside>
        </div>
      </div>
    </main>
  );
}
