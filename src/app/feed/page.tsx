
"use client";

import {
  FormEvent,
  useCallback,
  useEffect,
  useState,
  useRef,
} from "react";
import Link from "next/link";
import { useGlobalLanguage } from "@/components/GlobalLanguageProvider";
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
  user_id: number;
  full_name: string | null;
  username: string | null;
  avatar_url: string | null;
};

type Destination = {
  type: string;
  company_id?: string | null;
  company_name?: string | null;
};

type FeedMedia = {
  id: string;
  url: string;
  type: "image" | "video";
  mimeType: string;
  sizeBytes: number;
};

type FeedComment = {
  id: string;
  parent_id: string | null;
  content: string;
  created_at: string;
  author_id: number | null;
  author_name: string;
  publisher_type?: AccountType | null;
  company_id?: string | null;
  company_name?: string | null;
  account_name?: string | null;
};

type FeedActor = {
  user_id: number;
  account_name: string;
  publisher_type: AccountType | null;
  company_id: string | null;
  created_at: string;
};

type FeedPost = {
  id: string | number;
  author_id: number | null;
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
  visibility?: "public" | "private";
  media: FeedMedia[];
  like_count: number;
  comment_count: number;
  share_count: number;
  viewer_liked: boolean;
  viewer_follows: boolean;
};

type SponsoredCampaign = {
  id: string;
  headline: string;
  body: string;
  destination_url: string | null;
  campaign_type: "advertisement" | "product_promotion";
  product_id: string | null;
  company_name: string;
  creative_url: string;
  creative_type: "image" | "video";
  product_name: string | null;
};

type FeedResponse = {
  success?: boolean;
  posts?: FeedPost[];
  sponsoredCampaigns?: SponsoredCampaign[];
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


function FeedVideo({ src }: { src: string }) {
  const videoRef = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;

    video.muted = true;
    if (typeof IntersectionObserver === "undefined") {
      void video.play().catch(() => undefined);
      return () => video.pause();
    }

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting && entry.intersectionRatio >= 0.5) {
            void video.play().catch(() => undefined);
          } else {
            video.pause();
          }
        }
      },
      { threshold: [0, 0.5, 1], rootMargin: "160px 0px" }
    );

    observer.observe(video);
    return () => {
      observer.disconnect();
      video.pause();
    };
  }, [src]);

  return (
    <video
      ref={videoRef}
      src={src}
      controls
      muted
      loop
      playsInline
      preload="none"
      className="max-h-[620px] w-full bg-black object-cover sm:rounded-xl"
    />
  );
}

export default function FeedPage() {
  const { t } = useGlobalLanguage();
  const router = useRouter();

  const [posts, setPosts] = useState<FeedPost[]>([]);
  const [sponsoredCampaigns, setSponsoredCampaigns] = useState<SponsoredCampaign[]>([]);
  const [commentsByPost, setCommentsByPost] = useState<Record<string, FeedComment[]>>({});
  const [likesByPost, setLikesByPost] = useState<Record<string, FeedActor[]>>({});
  const [sharesByPost, setSharesByPost] = useState<Record<string, FeedActor[]>>({});
  const [activityOpen, setActivityOpen] = useState<Record<string, boolean>>({});
  const [commentDrafts, setCommentDrafts] = useState<Record<string, string>>({});
  const [openComments, setOpenComments] = useState<Record<string, boolean>>({});
  const [loadingComments, setLoadingComments] = useState<Record<string, boolean>>({});
  const [reportTarget, setReportTarget] = useState<string | null>(null);
  const [reportReasons, setReportReasons] = useState<Record<string, string>>({});
  const [reportDetails, setReportDetails] = useState<Record<string, string>>({});
  const [companies, setCompanies] = useState<Company[]>([]);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [searchQuery, setSearchQuery] = useState("");

  const [accountType, setAccountType] =
    useState<AccountType>("personal");

  const [activeCompanyId, setActiveCompanyId] =
    useState("");

  const [content, setContent] = useState("");
  const [mediaFiles, setMediaFiles] = useState<File[]>([]);
  const [visibility, setVisibility] = useState<"public" | "private">("public");
  const [includeCompanySpace, setIncludeCompanySpace] = useState(false);
  const [guidelinesAccepted, setGuidelinesAccepted] =
    useState(false);
  const [composerOpen, setComposerOpen] = useState(false);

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
    profile?.full_name || "BLIN9 Member";

  const loadFeed = useCallback(async (query?: string) => {
    const term = (query ?? searchQuery).trim();
    const response = await fetch("/api/feed?q=" + encodeURIComponent(term), {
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
        data.error || "Unable to load BLIN9 Feed."
      );
    }

    setPosts(Array.isArray(data.posts) ? data.posts : []);
    setSponsoredCampaigns(Array.isArray(data.sponsoredCampaigns) ? data.sponsoredCampaigns : []);
  }, [router, searchQuery]);

  useEffect(() => {
    if (typeof window !== "undefined" && new URLSearchParams(window.location.search).get("create") === "1") {
      setComposerOpen(true);
    }
  }, []);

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
          setSponsoredCampaigns(
            Array.isArray(feedData.sponsoredCampaigns)
              ? feedData.sponsoredCampaigns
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
      setMediaFiles([]);
      setGuidelinesAccepted(false);
      setVisibility("public");
      setIncludeCompanySpace(false);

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

    if (!cleanContent && mediaFiles.length === 0) {
      setError("Write a post or attach at least one photo or video.");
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

    const destinations = [
      ...(visibility === "public" ? ["public"] : []),
      ...(accountType === "company" && includeCompanySpace && visibility === "public" ? ["company"] : []),
    ];

    try {
      setPublishing(true);
      setError("");
      setMessage("");

      const uploadedMediaIds: string[] = [];

      for (const file of mediaFiles) {
        const prepareResponse = await fetch("/api/media/upload", {
          method: "POST",
          credentials: "same-origin",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            fileName: file.name,
            mimeType: file.type,
            sizeBytes: file.size,
            category: "feed",
          }),
        });
        const prepareData = await prepareResponse.json();
        if (!prepareResponse.ok || !prepareData.success || !prepareData.upload) {
          throw new Error(prepareData.error || "Unable to prepare media upload.");
        }

        let putResponse: Response;
        try {
          putResponse = await fetch(prepareData.upload.uploadUrl, {
            method: "PUT",
            mode: "cors",
            headers: prepareData.upload.headers,
            body: file,
          });
        } catch {
          throw new Error("Browser could not reach Cloudflare R2. Check the R2 bucket CORS rules for this BLIN9 Preview domain, then retry the upload.");
        }
        if (!putResponse.ok) {
          throw new Error(`Cloudflare R2 upload failed (HTTP ${putResponse.status}). Check the bucket CORS and upload permissions.`);
        }

        const completeResponse = await fetch("/api/media/complete", {
          method: "POST",
          credentials: "same-origin",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            mediaId: prepareData.upload.mediaId,
            objectKey: prepareData.upload.objectKey,
            fileName: file.name,
            mimeType: file.type,
            sizeBytes: file.size,
            category: "feed",
          }),
        });
        const completeData = await completeResponse.json();
        if (!completeResponse.ok || !completeData.success) {
          throw new Error(completeData.error || "Unable to verify uploaded media.");
        }
        uploadedMediaIds.push(completeData.media.id);
      }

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
          visibility,
          includeCompanySpace: includeCompanySpace && visibility === "public",
          mediaIds: uploadedMediaIds,
        }),
      });

      const data = await response.json().catch(() => ({}));

      if (!response.ok || !data.success) {
        throw new Error(
          data.error || `Publishing failed (HTTP ${response.status}). Please retry.`
        );
      }

      setContent("");
      setMediaFiles([]);
      setGuidelinesAccepted(false);
      setVisibility("public");
      setIncludeCompanySpace(false);
      setMessage(visibility === "public" ? "Post published successfully in the Public Feed." : "Private post saved. Only you can see it.");
      setComposerOpen(false);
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

  async function loadComments(postId: string) {
    setLoadingComments((current) => ({ ...current, [postId]: true }));
    try {
      const response = await fetch(`/api/feed/engagement?postId=${encodeURIComponent(postId)}`, {
        credentials: "same-origin",
        cache: "no-store",
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Unable to load comments.");
      setCommentsByPost((current) => ({ ...current, [postId]: Array.isArray(data.comments) ? data.comments : [] }));
      setLikesByPost((current) => ({ ...current, [postId]: Array.isArray(data.likes) ? data.likes : [] }));
      setSharesByPost((current) => ({ ...current, [postId]: Array.isArray(data.shares) ? data.shares : [] }));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to load comments.");
    } finally {
      setLoadingComments((current) => ({ ...current, [postId]: false }));
    }
  }

  async function toggleComments(postId: string) {
    const nextOpen = !openComments[postId];
    setOpenComments((current) => ({ ...current, [postId]: nextOpen }));
    if (nextOpen && !commentsByPost[postId]) await loadComments(postId);
  }

  async function toggleFollow(post: FeedPost) {
    const isCompany = post.publisher_type === "company";
    const targetType = isCompany ? "company" : "personal";
    if (!isCompany && (!post.author_id || post.author_id === profile?.user_id)) return;
    try {
      const response = await fetch("/api/feed/engagement", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: post.viewer_follows ? "unfollow" : "follow",
          targetType,
          ...(isCompany ? { companyId: post.company_id } : { targetUserId: post.author_id }),
        }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Unable to update follow.");
      await loadFeed();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to update follow.");
    }
  }

  async function toggleLike(post: FeedPost) {
    try {
      const response = await fetch("/api/feed/engagement", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: post.viewer_liked ? "unlike" : "like", postId: post.id }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Unable to update like.");
      await loadFeed();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to update like.");
    }
  }

  async function submitComment(postId: string) {
    const draft = (commentDrafts[postId] || "").trim();
    if (!draft) return;
    try {
      const response = await fetch("/api/feed/engagement", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "comment", postId, content: draft }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Unable to publish comment.");
      setCommentDrafts((current) => ({ ...current, [postId]: "" }));
      await Promise.all([loadComments(postId), loadFeed()]);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to publish comment.");
    }
  }

  async function submitReport(postId: string) {
    try {
      const response = await fetch("/api/feed/engagement", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "report",
          postId,
          reason: reportReasons[postId] || "other",
          details: reportDetails[postId] || "",
        }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Unable to submit report.");
      setMessage(data.alreadyReported ? "You have already reported this post." : "Report submitted for review.");
      setReportTarget(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to submit report.");
    }
  }

  async function shareToInbox(post: FeedPost) {
    const target = window.prompt(
      "Send this post to an accepted personal connection using @username, or to a company inbox using company:slug.",
    );
    if (target === null || !target.trim()) return;

    const value = target.trim();
    const isCompany = value.toLowerCase().startsWith("company:");
    const recipient = isCompany ? value.slice("company:".length).trim() : value.replace(/^@/, "").trim();
    if (!recipient) {
      setError(isCompany ? "Enter a company slug." : "Enter a BLIN9 username.");
      return;
    }

    try {
      const response = await fetch("/api/feed/engagement", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "shareToInbox",
          postId: post.id,
          recipientType: isCompany ? "company" : "personal",
          ...(isCompany ? { company: recipient } : { username: recipient }),
        }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Unable to send this post to the inbox.");
      setMessage("Post sent to inbox.");
      router.push("/chat?conversationId=" + encodeURIComponent(data.conversationId));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to send this post to the inbox.");
    }
  }

  async function sharePost(post: FeedPost) {
    const url = `${window.location.origin}/feed#post-${post.id}`;
    try {
      await navigator.clipboard.writeText(url);
      const response = await fetch("/api/feed/engagement", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "share", postId: post.id }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Unable to record share.");
      setMessage("Post link copied.");
      await loadFeed();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to share the post.");
    }
  }

  if (loading) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-[#070b14] text-white">
        <div className="text-center">
          <div className="mx-auto mb-4 h-10 w-10 animate-spin rounded-full border-2 border-blue-500 border-t-transparent" />
          <p className="text-sm text-slate-400">
            Loading BLIN9 Feed...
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
            BLIN9<span className="text-blue-400">.</span>
          </Link>

          <div className="hidden flex-1 justify-center md:flex">
            <div className="relative w-full max-w-md">
              <span className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-500">
                ⌕
              </span>
              <input
                value={searchQuery}
                onChange={(event) => setSearchQuery(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Enter") {
                    event.preventDefault();
                    void loadFeed(searchQuery).catch((err) =>
                      setError(err instanceof Error ? err.message : "Search failed.")
                    );
                  }
                }}
                aria-label="Search BLIN9 Feed"
                placeholder="Search posts, people, or companies"
                className="w-full rounded-full border border-white/10 bg-white/[0.035] py-2.5 pl-10 pr-4 text-sm text-white outline-none placeholder:text-slate-500 focus:border-blue-400/60"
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

            <button type="button" onClick={() => setComposerOpen(true)} className="hidden rounded-xl bg-gradient-to-r from-blue-600 to-cyan-500 px-4 py-2 text-xs font-bold text-white shadow-lg shadow-blue-950/30 transition hover:-translate-y-0.5 sm:inline-flex">
              + Create
            </button>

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
                  BLIN9 Feed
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
            </section>

            <section className="rounded-2xl border border-blue-400/15 bg-gradient-to-br from-blue-500/10 to-transparent p-4">
              <p className="text-sm font-bold text-blue-200">
                BLIN9 Ecosystem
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
              BLIN9 <span className="text-blue-400">Feed.</span>
            </h1>

            <p className="mt-2 text-sm leading-6 text-slate-400">
              Discover updates, insights, and opportunities
              from the BLIN9 ecosystem.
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

          {/* POST COMPOSER — opened from the floating create action */}
          {composerOpen && (
            <div className="fixed inset-0 z-[1300] flex items-end justify-center bg-[#020611]/80 p-0 backdrop-blur-md sm:items-center sm:p-5" onClick={() => !publishing && setComposerOpen(false)}>
              <section role="dialog" aria-modal="true" aria-labelledby="create-post-title" className="max-h-[92dvh] w-full max-w-2xl overflow-y-auto rounded-t-3xl border border-white/10 bg-[#0b1728] p-5 shadow-2xl shadow-black/60 sm:rounded-3xl sm:p-7" onClick={(event) => event.stopPropagation()}>
                <div className="mb-5 flex items-center justify-between gap-4">
                  <div>
                    <p className="text-[10px] font-extrabold tracking-[0.24em] text-cyan-300">BLIN9 CREATOR STUDIO</p>
                    <h2 id="create-post-title" className="mt-1 text-xl font-bold text-white">Create a post</h2>
                  </div>
                  <button type="button" disabled={publishing} onClick={() => setComposerOpen(false)} aria-label="Close create post" className="grid h-10 w-10 place-items-center rounded-full border border-white/10 text-xl text-slate-300 hover:bg-white/10 disabled:opacity-40">×</button>
                </div>
            <div className="mb-4 flex items-center gap-3">
              <div className="grid h-11 w-11 shrink-0 place-items-center rounded-full border border-blue-400/30 bg-blue-500/15 font-bold text-blue-200">
                {getInitials(publisherName)}
              </div>

              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-bold">
                  {publisherName}
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  Create a post on BLIN9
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

              <div className="mt-4 rounded-xl border border-white/10 bg-white/[0.025] p-4">
                <label htmlFor="feed-media" className="block text-xs font-bold text-slate-200">
                  Add photos or videos
                </label>
                <p className="mt-1 text-[11px] leading-5 text-slate-500">
                  Up to 5 files. Images up to 10 MB; videos up to 100 MB and 30 seconds.
                </p>
                <input
                  id="feed-media"
                  type="file"
                  accept="image/jpeg,image/png,image/webp,image/gif,video/mp4,video/webm"
                  multiple
                  disabled={publishing}
                  onChange={async (event) => {
                    const selected = Array.from(event.target.files || []);
                    event.target.value = "";
                    if (selected.length + mediaFiles.length > 5) {
                      setError("You can attach up to 5 media files.");
                      return;
                    }
                    for (const file of selected) {
                      const isImage = ["image/jpeg", "image/png", "image/webp", "image/gif"].includes(file.type);
                      const isVideo = ["video/mp4", "video/webm"].includes(file.type);
                      if (!isImage && !isVideo) {
                        setError("Only JPG, PNG, WebP, GIF, MP4, and WebM are supported.");
                        return;
                      }
                      if (file.size > (isImage ? 10 : 100) * 1024 * 1024) {
                        setError(isImage ? "Each image must be 10 MB or smaller." : "Each video must be 100 MB or smaller.");
                        return;
                      }
                      if (isVideo) {
                        const objectUrl = URL.createObjectURL(file);
                        let duration = 0;
                        try {
                          duration = await new Promise<number>((resolve, reject) => {
                            const video = document.createElement("video");
                            video.preload = "metadata";
                            video.onloadedmetadata = () => resolve(video.duration);
                            video.onerror = () => reject(new Error("Unable to read video metadata."));
                            video.src = objectUrl;
                          });
                        } catch {
                          URL.revokeObjectURL(objectUrl);
                          setError("Unable to read the selected video.");
                          return;
                        }
                        URL.revokeObjectURL(objectUrl);
                        if (!Number.isFinite(duration) || duration > 30) {
                          setError("BLIN9 Feed videos must be 30 seconds or shorter.");
                          return;
                        }
                      }
                    }
                    setMediaFiles((current) => [...current, ...selected]);
                    setError("");
                  }}
                  className="mt-3 block w-full text-xs text-slate-300 file:mr-3 file:rounded-lg file:border-0 file:bg-blue-500/15 file:px-3 file:py-2 file:text-xs file:font-semibold file:text-blue-200 hover:file:bg-blue-500/25"
                />
                {mediaFiles.length > 0 && (
                  <ul className="mt-3 space-y-2">
                    {mediaFiles.map((file, index) => (
                      <li key={file.name + file.size + index} className="flex items-center justify-between gap-3 rounded-lg bg-black/20 px-3 py-2 text-xs">
                        <span className="min-w-0 truncate text-slate-300">{file.name}</span>
                        <button
                          type="button"
                          disabled={publishing}
                          onClick={() => setMediaFiles((current) => current.filter((_, itemIndex) => itemIndex !== index))}
                          className="shrink-0 text-red-300 hover:text-red-200"
                        >
                          Remove
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              {/* POST VISIBILITY AND OPTIONAL COMPANY DESTINATION */}
              <div className="mt-4 rounded-xl border border-white/10 bg-white/[0.025] p-4">
                <p className="mb-3 text-xs font-bold text-slate-300">Who can see this post?</p>
                <div className="grid gap-2 sm:grid-cols-2">
                  <label className={`flex cursor-pointer items-start gap-3 rounded-xl border p-3 ${visibility === "public" ? "border-blue-400/50 bg-blue-500/10" : "border-white/10"}`}>
                    <input type="radio" name="post-visibility" value="public" checked={visibility === "public"} onChange={() => setVisibility("public")} className="mt-1 accent-blue-500" />
                    <span><span className="block text-xs font-bold text-white">Public</span><span className="mt-1 block text-[11px] text-slate-400">Visible to everyone in the BLIN9 Public Feed.</span></span>
                  </label>
                  <label className={`flex cursor-pointer items-start gap-3 rounded-xl border p-3 ${visibility === "private" ? "border-blue-400/50 bg-blue-500/10" : "border-white/10"}`}>
                    <input type="radio" name="post-visibility" value="private" checked={visibility === "private"} onChange={() => { setVisibility("private"); setIncludeCompanySpace(false); }} className="mt-1 accent-blue-500" />
                    <span><span className="block text-xs font-bold text-white">Private</span><span className="mt-1 block text-[11px] text-slate-400">Only you can see this post.</span></span>
                  </label>
                </div>
                {accountType === "company" && (
                  <label className={`mt-3 flex items-center gap-2 text-xs ${visibility === "public" ? "cursor-pointer text-slate-300" : "cursor-not-allowed text-slate-500"}`}>
                    <input type="checkbox" checked={includeCompanySpace && visibility === "public"} disabled={visibility === "private"} onChange={(event) => setIncludeCompanySpace(event.target.checked)} className="h-4 w-4 accent-blue-500" />
                    Also share to this Company Space (optional)
                  </label>
                )}
                <p className="mt-3 text-[11px] text-slate-500">Public is selected by default. Private posts are excluded from the public feed and visible only to you.</p>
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
                    BLIN9 Community Guidelines.
                  </span>
                </label>
              </div>

              <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
                <p className="text-[11px] text-slate-500">
                  Text, photo or video · Published immediately
                </p>

                <button
                  type="submit"
                  disabled={
                    publishing ||
                    switchingAccount ||
                    (!content.trim() && mediaFiles.length === 0) ||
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
            </div>
          )}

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

          {/* APPROVED AND PAID SPONSORED CAMPAIGNS */}
          {sponsoredCampaigns.length > 0 && (
            <section aria-label="Sponsored campaigns" className="mb-5 space-y-3">
              {sponsoredCampaigns.map((campaign) => (
                <article key={campaign.id} className="overflow-hidden rounded-2xl border border-cyan-400/20 bg-[#0c1827]">
                  <div className="flex items-center justify-between gap-3 border-b border-white/10 px-4 py-3">
                    <div className="min-w-0">
                      <p className="truncate text-xs font-bold text-white">{campaign.company_name}</p>
                      <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-cyan-300">Sponsored</p>
                    </div>
                    <span className="shrink-0 rounded-full border border-cyan-400/20 px-2 py-1 text-[9px] text-cyan-200">
                      {campaign.campaign_type === "product_promotion" ? "Product promotion" : "Advertisement"}
                    </span>
                  </div>
                  {campaign.creative_type === "video" ? (
                    <video src={campaign.creative_url} controls playsInline preload="none" className="max-h-[360px] w-full bg-black object-contain" />
                  ) : (
                    <img src={campaign.creative_url} alt={campaign.headline} loading="lazy" className="max-h-[360px] w-full bg-black object-contain" />
                  )}
                  <div className="p-4">
                    <h3 className="text-sm font-bold text-white">{campaign.headline}</h3>
                    {campaign.body && <p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-slate-300">{campaign.body}</p>}
                    {(campaign.destination_url || campaign.product_id) && (
                      <a
                        href={campaign.destination_url || "/market"}
                        target={campaign.destination_url ? "_blank" : undefined}
                        rel={campaign.destination_url ? "noopener noreferrer" : undefined}
                        className="mt-3 inline-flex rounded-lg bg-cyan-500/15 px-3 py-2 text-xs font-bold text-cyan-200 transition hover:bg-cyan-500/25"
                      >
                        {campaign.product_name ? "View " + campaign.product_name : "Learn more"}
                      </a>
                    )}
                  </div>
                </article>
              ))}
            </section>
          )}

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
                yet. Share the first update with the BLIN9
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
                    : post.author_name || "BLIN9 Member";

                const initials = getInitials(postPublisher);

                return (
                  <article
                    id={`post-${post.id}`}
                    key={post.id}
                    className="overflow-hidden rounded-2xl border border-white/10 bg-[#0c1422] transition hover:border-blue-400/20"
                    style={{ contentVisibility: "auto", containIntrinsicSize: "1px 720px" }}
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
                            {post.visibility === "private" && (
                              <span className="rounded-md border border-amber-400/20 bg-amber-400/10 px-2 py-0.5 text-[9px] font-bold tracking-wide text-amber-200">
                                PRIVATE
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

                        {(post.publisher_type === "company" || (post.author_id !== null && post.author_id !== profile?.user_id)) && (
                          <button type="button" onClick={() => void toggleFollow(post)}
                            className="rounded-lg border border-white/10 px-3 py-2 text-[10px] font-semibold text-slate-300 transition hover:border-cyan-400/30 hover:text-cyan-200">
                            {post.viewer_follows ? t("feed_following") : t("feed_follow")}
                          </button>
                        )}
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

                      {/* MEDIA ATTACHMENTS */}
                      {Array.isArray(post.media) && post.media.length > 0 && (
                        <div className="mt-4 grid gap-3 sm:grid-cols-2">
                          {post.media.map((media) => (
                            <div key={media.id} className="overflow-hidden rounded-xl border border-white/10 bg-black/20">
                              {media.type === "video" ? (
                                <FeedVideo src={media.url} />
                              ) : (
                                // eslint-disable-next-line @next/next/no-img-element
                                <img src={media.url} alt="BLIN9 Feed attachment" loading="lazy" className="max-h-[420px] w-full object-contain" />
                              )}
                            </div>
                          ))}
                        </div>
                      )}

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
                    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/[0.07] px-4 py-3 sm:px-5">
                      <div className="flex flex-wrap items-center gap-1">
                        <button type="button" onClick={() => void toggleLike(post)}
                          className={`rounded-lg px-3 py-2 text-xs font-semibold transition hover:bg-white/5 ${post.viewer_liked ? "text-blue-300" : "text-slate-400"}`}>
                          {post.viewer_liked ? "♥ Liked" : "♡ Like"} · {post.like_count || 0}
                        </button>
                        <button type="button" onClick={() => { setActivityOpen((v) => ({ ...v, [String(post.id)]: !v[String(post.id)] })); if (!commentsByPost[String(post.id)]) void loadComments(String(post.id)); }}
                          className="rounded-lg px-3 py-2 text-xs font-semibold text-slate-500 transition hover:bg-white/5 hover:text-blue-300">
                          View activity
                        </button>
                        <button type="button" onClick={() => void toggleComments(String(post.id))}
                          className="rounded-lg px-3 py-2 text-xs font-semibold text-slate-400 transition hover:bg-white/5 hover:text-cyan-300">
                          ◌ Comment · {post.comment_count || 0}
                        </button>
                      </div>
                      <div className="flex items-center gap-1">
                        <button type="button" onClick={() => void sharePost(post)}
                          className="rounded-lg px-3 py-2 text-xs font-semibold text-slate-400 transition hover:bg-white/5 hover:text-blue-300">
                          ↗ Share · {post.share_count || 0}
                        </button>
                        <button type="button" onClick={() => void shareToInbox(post)}
                          className="rounded-lg px-3 py-2 text-xs font-semibold text-cyan-300 transition hover:bg-white/5">
                          ✉ Send to inbox
                        </button>
                        <button type="button" onClick={() => setReportTarget(reportTarget === String(post.id) ? null : String(post.id))}
                          className="rounded-lg px-3 py-2 text-xs font-semibold text-slate-500 transition hover:bg-white/5 hover:text-rose-300">
                          Report
                        </button>
                      </div>
                    </div>

                    {activityOpen[String(post.id)] && (
                      <div className="border-t border-white/[0.07] bg-[#091321] px-4 py-4 sm:px-5">
                        <div className="grid gap-4 sm:grid-cols-2">
                          <div>
                            <h4 className="mb-2 text-xs font-bold uppercase tracking-wider text-slate-400">People who liked</h4>
                            {(likesByPost[String(post.id)] || []).length === 0 ? <p className="text-xs text-slate-500">No likes yet.</p> : <div className="space-y-2">{(likesByPost[String(post.id)] || []).map((actor, i) => <div key={`like-${actor.user_id}-${i}`} className="flex items-center justify-between gap-2 rounded-lg bg-white/[0.035] px-3 py-2"><span className="text-xs text-slate-200">{actor.account_name}</span><span className="text-[9px] uppercase text-cyan-300">{actor.publisher_type || "legacy"}</span></div>)}</div>}
                          </div>
                          <div>
                            <h4 className="mb-2 text-xs font-bold uppercase tracking-wider text-slate-400">People who shared</h4>
                            {(sharesByPost[String(post.id)] || []).length === 0 ? <p className="text-xs text-slate-500">No shares yet.</p> : <div className="space-y-2">{(sharesByPost[String(post.id)] || []).map((actor, i) => <div key={`share-${actor.user_id}-${i}`} className="flex items-center justify-between gap-2 rounded-lg bg-white/[0.035] px-3 py-2"><span className="text-xs text-slate-200">{actor.account_name}</span><span className="text-[9px] uppercase text-cyan-300">{actor.publisher_type || "legacy"}</span></div>)}</div>}
                          </div>
                        </div>
                        <p className="mt-3 text-[10px] text-slate-600">Report identities are kept private and are available to authorized moderators only.</p>
                      </div>
                    )}

                    {openComments[String(post.id)] && (
                      <div className="border-t border-white/[0.07] bg-[#091321] px-4 py-4 sm:px-5">
                        <h4 className="mb-3 text-xs font-bold uppercase tracking-wider text-slate-400">Discussion</h4>
                        {loadingComments[String(post.id)] ? <p className="text-xs text-slate-500">Loading comments…</p> : (
                          <div className="mb-4 space-y-3">
                            {(commentsByPost[String(post.id)] || []).length === 0 ? (
                              <p className="text-xs text-slate-500">No comments yet. Start the conversation.</p>
                            ) : (commentsByPost[String(post.id)] || []).map((comment) => (
                              <div key={comment.id} className={`rounded-xl bg-white/[0.035] p-3 ${comment.parent_id ? "ml-5 border-l border-blue-400/30" : ""}`}>
                                <div className="flex flex-wrap items-center gap-2">
                                  <p className="text-xs font-semibold text-slate-200">{comment.account_name || comment.author_name || "BLIN9 Member"}</p>
                                  {comment.publisher_type && <span className="rounded-md border border-white/10 px-1.5 py-0.5 text-[9px] uppercase tracking-wide text-cyan-300">{comment.publisher_type}</span>}
                                </div>
                                {comment.publisher_type === "company" && comment.author_name && <p className="mt-0.5 text-[10px] text-slate-500">Posted by {comment.author_name}</p>}
                                <p className="mt-1 whitespace-pre-wrap break-words text-sm leading-6 text-slate-300">{comment.content}</p>
                                <p className="mt-1 text-[10px] text-slate-600">{formatDate(comment.created_at)}</p>
                              </div>
                            ))}
                          </div>
                        )}
                        <form onSubmit={(event) => { event.preventDefault(); void submitComment(String(post.id)); }} className="flex flex-col gap-2 sm:flex-row">
                          <input
                            value={commentDrafts[String(post.id)] || ""}
                            onChange={(event) => setCommentDrafts((current) => ({ ...current, [String(post.id)]: event.target.value }))}
                            placeholder="Write a comment…"
                            maxLength={2000}
                            className={inputClass}
                            aria-label="Write a comment"
                          />
                          <button type="submit" disabled={!(commentDrafts[String(post.id)] || "").trim()}
                            className="rounded-xl bg-blue-600 px-4 py-3 text-xs font-bold text-white disabled:opacity-40">Comment</button>
                        </form>
                      </div>
                    )}

                    {reportTarget === String(post.id) && (
                      <div className="border-t border-rose-400/10 bg-rose-500/[0.035] px-4 py-4 sm:px-5">
                        <h4 className="mb-2 text-xs font-bold text-rose-200">Report this post</h4>
                        <select aria-label="Report reason" value={reportReasons[String(post.id)] || "spam"}
                          onChange={(event) => setReportReasons((current) => ({ ...current, [String(post.id)]: event.target.value }))}
                          className={inputClass}>
                          <option value="spam">Spam or misleading</option>
                          <option value="harassment">Harassment or hate</option>
                          <option value="illegal">Illegal or dangerous content</option>
                          <option value="misinformation">Misinformation</option>
                          <option value="other">Other</option>
                        </select>
                        <textarea aria-label="Report details" value={reportDetails[String(post.id)] || ""}
                          onChange={(event) => setReportDetails((current) => ({ ...current, [String(post.id)]: event.target.value }))}
                          placeholder="Additional details (optional)" maxLength={1000} className={`${inputClass} mt-2`} />
                        <div className="mt-2 flex justify-end gap-2">
                          <button type="button" onClick={() => setReportTarget(null)} className="rounded-lg px-3 py-2 text-xs text-slate-400">Cancel</button>
                          <button type="button" onClick={() => void submitReport(String(post.id))} className="rounded-lg bg-rose-600 px-4 py-2 text-xs font-bold text-white">Submit report</button>
                        </div>
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          )}

          <p className="py-8 text-center text-[10px] tracking-wide text-slate-600">
            BLIN9 · CONNECT BEYOND BOUNDARIES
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
                About BLIN9 Feed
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
                    Images supported
                  </span>
                  <span className="rounded-lg bg-white/5 px-2.5 py-1.5 text-[10px] text-slate-400">
                    Short video · Up to 30 sec
                  </span>
                </div>
              </div>
            </section>

            <section className="px-2 text-[10px] leading-5 text-slate-600">
              Respect other members. Share responsibly.
              Follow the BLIN9 Community Guidelines.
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
            href="/circle"
            className="flex flex-col items-center gap-1 rounded-xl py-2 text-[10px] text-slate-400"
          >
            <span className="text-lg">◎</span>
            Circle
          </Link>

          <button
            type="button"
            onClick={() => {
              setError("");
              setMessage("");
              setComposerOpen(true);
            }}
            aria-label="Create a post"
            className="flex flex-col items-center gap-1 rounded-xl py-1 text-[10px] font-semibold text-slate-200"
          >
            <span className="grid h-9 w-9 place-items-center rounded-2xl border border-blue-300/30 bg-gradient-to-br from-blue-500 to-cyan-400 text-2xl text-white shadow-lg shadow-blue-950/50">
              +
            </span>
            Create
          </button>

          <Link
            href="/connect"
            className="flex flex-col items-center gap-1 rounded-xl py-2 text-[10px] text-slate-400"
          >
            <span className="text-lg">⌘</span>
            Connect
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
