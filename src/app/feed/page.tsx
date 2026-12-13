
"use client";

import {
  FormEvent,
  ReactNode,
  useCallback,
  useEffect,
  useState,
  useRef,
} from "react";
import Link from "next/link";
import Image from "next/image";
import { GlobalLanguageSwitcher } from "@/components/GlobalLanguageProvider";
import Blin9Logo from "@/components/Blin9Logo";
import { useGlobalLanguage } from "@/components/GlobalLanguageProvider";
import { useRouter } from "next/navigation";
import { signOut } from "next-auth/react";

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
  playbackUrl?: string;
  thumbnailUrl?: string | null;
  transcriptUrl?: string | null;
  audioPlaybackUrl?: string | null;
  type: "image" | "video" | "audio";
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
  media_layout?: "auto" | "single" | "split";
  status: string;
  published_at: string | null;
  created_at: string;
  author_name: string | null;
  author_avatar_url?: string | null;
  author_username?: string | null;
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

type LiveRoom = {
  id: string;
  title: string;
  host_id?: number;
  host_name: string;
  host_avatar?: string | null;
  created_at?: string;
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
  hasMore?: boolean;
  nextCursor?: string | null;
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

function renderRichInline(value: string): ReactNode[] {
  const tokens = value.split(/(\*\*[^*]+\*\*|__[^_]+__|\*[^*]+\*|_[^_]+_)/g).filter(Boolean);
  return tokens.map((token, index) => {
    if (token.startsWith("**") && token.endsWith("**")) return <strong key={index} className="font-bold text-white">{token.slice(2, -2)}</strong>;
    if (token.startsWith("__") && token.endsWith("__")) return <u key={index}>{token.slice(2, -2)}</u>;
    if (token.startsWith("*") && token.endsWith("*")) return <em key={index}>{token.slice(1, -1)}</em>;
    if (token.startsWith("_") && token.endsWith("_")) return <em key={index}>{token.slice(1, -1)}</em>;
    return <span key={index}>{token}</span>;
  });
}

function renderRichText(value: string): ReactNode {
  return value.split("\n").map((line, index) => {
    if (!line.trim()) return <div key={index} className="h-2" />;
    const heading = line.match(/^(#{1,3})\s+(.+)$/);
    if (heading) {
      const Tag = heading[1].length === 1 ? "h3" : "h4";
      return <Tag key={index} className="my-2 font-bold text-white">{renderRichInline(heading[2])}</Tag>;
    }
    if (/^[-•]\s+/.test(line)) return <p key={index} className="pl-3 before:mr-2 before:content-['•']">{renderRichInline(line.replace(/^[-•]\s+/, ""))}</p>;
    if (/^\d+\.\s+/.test(line)) return <p key={index} className="pl-3">{renderRichInline(line)}</p>;
    return <p key={index}>{renderRichInline(line)}</p>;
  });
}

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


function FeedVideo({ src, fallbackSrc, poster, captions }: { src: string; fallbackSrc?: string; poster?: string | null; captions?: string | null }) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [activeSrc, setActiveSrc] = useState(src);
  const [playbackError, setPlaybackError] = useState(false);

  useEffect(() => {
    setActiveSrc(src);
    setPlaybackError(false);
  }, [src]);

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
          if (entry.isIntersecting && entry.intersectionRatio >= 0.35) {
            void video.play().catch(() => undefined);
          } else {
            video.pause();
          }
        }
      },
      { threshold: [0, 0.35, 0.5, 1], rootMargin: "320px 0px" }
    );

    observer.observe(video);
    return () => {
      observer.disconnect();
      video.pause();
    };
  }, [activeSrc]);

  function handlePlaybackError() {
    if (fallbackSrc && activeSrc !== fallbackSrc) {
      setActiveSrc(fallbackSrc);
      setPlaybackError(false);
      return;
    }
    setPlaybackError(true);
  }

  async function openFullscreen() {
    const video = videoRef.current;
    if (!video) return;
    try {
      if (video.requestFullscreen) await video.requestFullscreen();
      else {
        const legacy = video as HTMLVideoElement & { webkitEnterFullscreen?: () => void };
        legacy.webkitEnterFullscreen?.();
      }
    } catch { /* Native video controls remain available. */ }
  }

  return (
    <div className="relative w-full bg-black">
      <video
        ref={videoRef}
        src={activeSrc}
        poster={poster || undefined}
        controls
        muted
        loop
        playsInline
        preload="metadata"
        onError={handlePlaybackError}
        className="blin9-feed-video w-full bg-black object-contain"
      >
        {captions && <track kind="captions" src={captions} srcLang="id" label="Subtitle otomatis" default />}
      </video>
      {playbackError && <div role="status" className="absolute inset-x-3 bottom-3 z-10 rounded-lg border border-amber-300/20 bg-black/80 px-3 py-2 text-xs text-amber-100">Video belum dapat diputar. File asli dan hasil pemrosesan belum tersedia.</div>}
      <button type="button" onClick={() => void openFullscreen()} aria-label="Tampilkan video layar penuh"
        className="absolute right-3 top-3 z-10 rounded-full border border-white/20 bg-black/65 px-3 py-2 text-xs font-bold text-white backdrop-blur">
        ⛶ Layar penuh
      </button>
    </div>
  );
}

export default function FeedPage() {
  const { t } = useGlobalLanguage();
  const router = useRouter();

  const [posts, setPosts] = useState<FeedPost[]>([]);
  const [liveRooms, setLiveRooms] = useState<LiveRoom[]>([]);
  const [followingUserIds, setFollowingUserIds] = useState<number[]>([]);
  const [liveView, setLiveView] = useState<"all" | "following">("all");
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
  const contentRef = useRef<HTMLTextAreaElement>(null);
  const [videoFormat, setVideoFormat] = useState<"short" | "long">("short");
  const [mediaLayout, setMediaLayout] = useState<"auto" | "single" | "split">("auto");
  const [mediaFiles, setMediaFiles] = useState<File[]>([]);
  const [visibility, setVisibility] = useState<"public" | "private">("public");
  const [includeCompanySpace, setIncludeCompanySpace] = useState(false);
  const [guidelinesAccepted, setGuidelinesAccepted] =
    useState(false);
  const [composerOpen, setComposerOpen] = useState(false);

  const [loading, setLoading] = useState(true);
  const [hasMore, setHasMore] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const feedCursorRef = useRef<string | null>(null);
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

  function insertContentMarkup(before: string, after = before) {
    const field = contentRef.current;
    if (!field) return;
    const start = field.selectionStart;
    const end = field.selectionEnd;
    const selected = content.slice(start, end);
    const replacement = before + (selected || "teks") + after;
    const next = content.slice(0, start) + replacement + content.slice(end);
    setContent(next);
    window.requestAnimationFrame(() => {
      field.focus();
      const cursor = start + before.length + (selected ? selected.length : 4);
      field.setSelectionRange(cursor, cursor);
    });
  }


  const loadFeed = useCallback(async (query?: string, append = false) => {
    const term = (query ?? searchQuery).trim();
    const params = new URLSearchParams({ q: term, limit: "20" });
    if (append && feedCursorRef.current) params.set("cursor", feedCursorRef.current);
    const response = await fetch("/api/feed?" + params.toString(), {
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
      throw new Error(data.error || "Unable to load BLIN9 Feed.");
    }

    const incoming = Array.isArray(data.posts) ? data.posts : [];
    if (append) {
      setPosts(current => {
        const known = new Set(current.map(post => String(post.id)));
        return [...current, ...incoming.filter(post => !known.has(String(post.id)))];
      });
    } else {
      setPosts(incoming);
    }
    feedCursorRef.current = data.nextCursor || null;
    setHasMore(Boolean(data.hasMore));
    if (!append) setSponsoredCampaigns(Array.isArray(data.sponsoredCampaigns) ? data.sponsoredCampaigns : []);
    return incoming;
  }, [router, searchQuery]);

  const loadMoreFeed = useCallback(async () => {
    if (!hasMore || loadingMore || !feedCursorRef.current) return;
    setLoadingMore(true);
    try {
      await loadFeed(undefined, true);
    } catch (error) {
      setError(error instanceof Error ? error.message : "Unable to load more posts.");
    } finally {
      setLoadingMore(false);
    }
  }, [hasMore, loadingMore, loadFeed]);

  const loadLiveRooms = useCallback(async () => {
    try {
      const response = await fetch("/api/live", { credentials: "same-origin", cache: "no-store" });
      if (!response.ok) return;
      const data = await response.json();
      setLiveRooms(Array.isArray(data.rooms) ? data.rooms : []);
    } catch { /* Live availability must not block the regular Feed. */ }
  }, []);

  useEffect(() => {
    void loadLiveRooms();
    const timer = window.setInterval(() => void loadLiveRooms(), 15000);
    return () => window.clearInterval(timer);
  }, [loadLiveRooms]);

  useEffect(() => {
    let active = true;
    fetch("/api/follow", { credentials: "same-origin", cache: "no-store" })
      .then(async (response) => {
        if (!response.ok) return [];
        const data = await response.json();
        return Array.isArray(data.following) ? data.following : [];
      })
      .then((items: Array<{ target_type?: string; target_user_id?: number }>) => {
        if (active) setFollowingUserIds(items
          .filter((item) => item.target_type === "personal" && Number.isSafeInteger(Number(item.target_user_id)))
          .map((item) => Number(item.target_user_id)));
      })
      .catch(() => undefined);
    return () => { active = false; };
  }, []);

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

        // BLIN9 is personal-account-only: synchronize the server-side
        // publishing account before enabling the local composer.
        const accountResponse = await fetch("/api/account/switch", {
          method: "POST",
          credentials: "same-origin",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ type: "personal" }),
        });
        const accountData = await accountResponse.json().catch(() => ({}));
        if (!accountResponse.ok || !accountData.success) {
          throw new Error(accountData.error || "Unable to activate your Personal Account for publishing.");
        }

        if (!active) return;

        const companyList = Array.isArray(
          companiesData.companies
        )
          ? companiesData.companies
          : [];

        setCompanies(companyList);
        setProfile(profileData.profile || null);

        // BLIN9 social-only experience: all publishing uses the member's personal identity.
        setAccountType("personal");
        setActiveCompanyId("");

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
          mediaLayout,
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
      setComposerOpen(false);
      const refreshedPosts = await loadFeed();
      const publishedPost = Array.isArray(refreshedPosts)
        ? refreshedPosts.find((post) => String(post.id) === String(data.post?.id))
        : undefined;
      const attachedMediaCount = Array.isArray(publishedPost?.media) ? publishedPost.media.length : 0;
      if (uploadedMediaIds.length > 0 && attachedMediaCount !== uploadedMediaIds.length) {
        setError("Post tersimpan, tetapi lampiran media belum terbaca kembali di Feed. Jangan unggah ulang dulu; periksa status media pada post ini.");
        return;
      }
      setMessage(uploadedMediaIds.length > 0
        ? (visibility === "public" ? "Post dan lampiran media berhasil tersimpan di Public Feed. Video akan tampil setelah browser memuat file." : "Post dan lampiran media tersimpan. Hanya kamu yang dapat melihatnya.")
        : (visibility === "public" ? "Post published successfully in the Public Feed." : "Private post saved. Only you can see it."));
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
      // Dismiss the Android/iOS software keyboard after Enter or Send.
      if (typeof document !== "undefined" && document.activeElement instanceof HTMLElement) {
        document.activeElement.blur();
      }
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
    <main className="blin9-feed-page min-h-screen bg-[#070b14] text-[#f5f8ff]">
      {/* HEADER */}
      <header className="blin9-feed-header sticky top-0 z-40 border-b border-white/10 bg-[#070b14]/95 backdrop-blur-xl">
        <div className="blin9-feed-header-inner mx-auto flex max-w-[1500px] items-center justify-between gap-3 px-4 py-3 md:px-7">
          <Link href="/feed" className="flex shrink-0 items-center gap-2 text-xl font-black tracking-tight" aria-label="BLIN9 Feed">
            <Blin9Logo className="text-xl" />
          </Link>

          <div className="blin9-feed-search hidden flex-1 justify-center md:flex">
            <div className="relative w-full max-w-md">
              <span className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-500">⌕</span>
              <input
                value={searchQuery}
                onChange={(event) => setSearchQuery(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Enter") {
                    event.preventDefault();
                    void loadFeed(searchQuery).catch((err) => setError(err instanceof Error ? err.message : "Search failed."));
                  }
                }}
                aria-label="Search BLIN9 Feed"
                placeholder="Search BLIN9"
                className="w-full rounded-full border border-white/10 bg-white/[0.035] py-2.5 pl-10 pr-4 text-sm text-white outline-none placeholder:text-slate-500 focus:border-blue-400/60"
              />
            </div>
          </div>

          <div className="blin9-feed-header-actions flex items-center gap-2">
            <Link href="/creator-studio" className="hidden rounded-full bg-gradient-to-r from-blue-600 to-cyan-500 px-4 py-2 text-xs font-bold text-white shadow-lg shadow-blue-950/30 transition hover:-translate-y-0.5 sm:inline-flex">
              + Create
            </Link>
            <Link href="/connect" aria-label="Find friends" title="Find friends" className="grid h-9 w-9 place-items-center rounded-full border border-white/10 text-slate-200 hover:border-blue-400/40">♙+</Link>
            <Link href="/chat" aria-label="Inbox" title="Inbox" className="grid h-9 w-9 place-items-center rounded-full border border-white/10 text-slate-200 hover:border-blue-400/40">✉</Link>
            <Link href="/notifications" aria-label="Notifications" title="Notifications" className="grid h-9 w-9 place-items-center rounded-full border border-white/10 text-slate-200 hover:border-blue-400/40">♧</Link>
            <GlobalLanguageSwitcher placement="inline" />
            <button type="button" onClick={() => void signOut({ callbackUrl: "/login" })} className="blin9-feed-logout" aria-label="Logout" title="Logout">Logout</button>
            <Link href="/account" className="blin9-feed-avatar grid h-9 w-9 shrink-0 place-items-center overflow-hidden rounded-full border border-blue-400/30 bg-blue-500/10 text-sm font-bold text-blue-200" aria-label="My profile">
              {profile?.avatar_url ? (
                <Image src={profile.avatar_url} alt="" width={36} height={36} unoptimized className="h-full w-full object-cover" />
              ) : (
                getInitials(authorName)
              )}
            </Link>
          </div>
        </div>
      </header>

      <div className="mx-auto grid max-w-[1500px] gap-6 px-4 py-6 md:px-7 lg:grid-cols-[230px_minmax(0,1fr)_260px]">
        {/* DESKTOP NAVIGATION */}
        <aside className="blin9-feed-sidebar hidden lg:block">
          <div className="sticky top-24">
            <section className="rounded-2xl border border-white/10 bg-[#0c1422] p-3">
              <p className="mb-3 px-3 text-[10px] font-extrabold tracking-[0.2em] text-slate-500">YOUR BLIN9</p>
              <nav className="space-y-1" aria-label="Main navigation">
                <Link href="/feed" className="blin9-side-link active"><span>▣</span> Feed</Link>
                <Link href="/connect" className="blin9-side-link"><span>⌕</span> Discover</Link>
                <Link href="/following-feed" className="blin9-side-link"><span>♡</span> Following</Link>
                <Link href="/live" className="blin9-side-link"><span className="text-rose-400">●</span> Live</Link>
                <Link href="/clips" className="blin9-side-link"><span>▤</span> Clips</Link>
                <Link href="/chat" className="blin9-side-link"><span>✉</span> Inbox</Link>
                <Link href="/connect" className="blin9-side-link"><span>♧</span> Friends</Link>
              </nav>
              <div className="my-3 border-t border-white/[0.07]" />
              <nav className="space-y-1" aria-label="Account navigation">
                <Link href="/account" className="blin9-side-link secondary"><span>◉</span> My Profile</Link>
                
              </nav>
            </section>
          </div>
        </aside>

        {/* MAIN FEED */}
        <section className="min-w-0">
          <div className="blin9-feed-heading mb-4 flex items-center justify-between">
            <div>
              <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-blue-300">Your network</p>
              <h1 className="mt-1 text-2xl font-extrabold tracking-tight text-white md:text-3xl">For you</h1>
            </div>
            <button type="button" onClick={async () => { try { setError(""); await Promise.all([loadFeed(), loadLiveRooms()]); setMessage("Feed refreshed."); } catch (err) { setError(err instanceof Error ? err.message : "Unable to refresh Feed."); } }} aria-label="Refresh Feed" title="Refresh Feed" className="blin9-feed-refresh">↻</button>
          </div>
          <div className="mb-5 flex flex-wrap items-center gap-2 rounded-2xl border border-white/10 bg-[#0c1422] p-2">
            <span className="px-2 text-[10px] font-bold uppercase tracking-wider text-slate-500">Explore</span>
            <Link href="/feed" className="rounded-full bg-blue-500/15 px-3 py-2 text-xs font-semibold text-blue-200">For You</Link>
            <Link href="/following-feed" className="rounded-full px-3 py-2 text-xs font-semibold text-slate-300 hover:bg-white/5">Following</Link>
            <button type="button" onClick={() => setLiveView("following")} className={`rounded-full px-3 py-2 text-xs font-semibold ${liveView === "following" ? "bg-rose-500/15 text-rose-200" : "text-slate-300 hover:bg-white/5"}`}>Following Live</button>
            <Link href="/clips" className="rounded-full px-3 py-2 text-xs font-semibold text-slate-300 hover:bg-white/5">Clips</Link>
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
                {error && (
                  <div role="alert" aria-live="assertive" className="mb-4 rounded-xl border border-red-400/30 bg-red-500/10 p-3 text-sm leading-6 text-red-200">
                    <strong className="block text-xs uppercase tracking-wide">Post belum berhasil</strong>
                    <span>{error}</span>
                  </div>
                )}
                {message && (
                  <div role="status" aria-live="polite" className="mb-4 rounded-xl border border-emerald-400/30 bg-emerald-500/10 p-3 text-sm text-emerald-200">
                    {message}
                  </div>
                )}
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

            <div className="mb-4 rounded-xl border border-white/10 bg-white/[0.025] px-4 py-3">
              <span className="block text-[10px] font-semibold uppercase tracking-wider text-slate-500">Publishing as</span>
              <span className="mt-1 block text-sm font-bold text-slate-200">Personal Account</span>
            </div>

            <form onSubmit={publishPost}>
              <div className="mb-2 flex flex-wrap items-center gap-2 rounded-xl border border-white/10 bg-white/[0.025] p-2" aria-label="Text formatting">
                <button type="button" onClick={() => insertContentMarkup("**")} className="rounded-lg border border-white/10 px-3 py-2 text-xs font-black text-white" aria-label="Bold">B</button>
                <button type="button" onClick={() => insertContentMarkup("*")} className="rounded-lg border border-white/10 px-3 py-2 text-xs italic text-white" aria-label="Italic">I</button>
                <button type="button" onClick={() => insertContentMarkup("__")} className="rounded-lg border border-white/10 px-3 py-2 text-xs text-white underline" aria-label="Underline">U</button>
                <button type="button" onClick={() => insertContentMarkup("## ", "")} className="rounded-lg border border-white/10 px-3 py-2 text-xs font-bold text-white" aria-label="Heading">H</button>
                <button type="button" onClick={() => insertContentMarkup("• ", "")} className="rounded-lg border border-white/10 px-3 py-2 text-xs text-white" aria-label="Bullet list">• List</button>
                <span className="text-[10px] text-slate-500">Format teks dengan judul, tebal, miring, garis bawah, dan daftar.</span>
              </div>
              <textarea
                ref={contentRef}
                value={content}
                onChange={(event) => {
                  setContent(event.target.value);
                  setError("");
                }}
                maxLength={5000}
                rows={6}
                placeholder="Tulis cerita, gunakan toolbar untuk format teks..."
                className={`${inputClass} min-h-32 resize-y leading-7`}
              />

              <div className="mt-2 text-right text-[11px] text-slate-500">
                {content.length}/5000
              </div>

              <div className="mt-4 rounded-xl border border-white/10 bg-white/[0.025] p-4">
                <label htmlFor="feed-media" className="block text-xs font-bold text-slate-200">
                  Add photos, videos or music
                </label>
                <p className="mt-1 text-[11px] leading-5 text-slate-500">
                  Up to 5 files. Images 10 MB, videos 100 MB (Shorts up to 60 sec or long videos up to 20 min), soundtrack 20 MB.
                </p>
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  <span className="text-[10px] font-semibold text-slate-400">Media layout:</span>
                  {(["auto", "single", "split"] as const).map(mode => <button key={mode} type="button" aria-pressed={mediaLayout === mode} onClick={() => setMediaLayout(mode)} className={`rounded-lg border px-3 py-2 text-[10px] font-bold ${mediaLayout === mode ? "border-cyan-300/40 bg-cyan-300/10 text-cyan-100" : "border-white/10 text-slate-400"}`}>{mode === "auto" ? "Auto" : mode === "single" ? "1 sisi" : "2 sisi"}</button>)}
                </div>
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  <span className="text-[10px] font-semibold text-slate-400">Video format:</span>
                  <button type="button" onClick={() => setVideoFormat("short")} aria-pressed={videoFormat === "short"} className={`rounded-lg border px-3 py-2 text-[10px] font-bold ${videoFormat === "short" ? "border-cyan-300/40 bg-cyan-300/10 text-cyan-100" : "border-white/10 text-slate-400"}`}>Shorts · max 60 sec</button>
                  <button type="button" onClick={() => setVideoFormat("long")} aria-pressed={videoFormat === "long"} className={`rounded-lg border px-3 py-2 text-[10px] font-bold ${videoFormat === "long" ? "border-cyan-300/40 bg-cyan-300/10 text-cyan-100" : "border-white/10 text-slate-400"}`}>Long video · max 20 min</button>
                </div>
                <input
                  id="feed-media"
                  type="file"
                  accept="image/jpeg,image/png,image/webp,image/gif,video/mp4,video/webm,audio/mpeg,audio/mp4,audio/wav,audio/ogg,audio/aac"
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
                      const isAudio = ["audio/mpeg", "audio/mp4", "audio/wav", "audio/ogg", "audio/aac"].includes(file.type);
                      if (!isImage && !isVideo && !isAudio) {
                        setError("Only JPG, PNG, WebP, GIF, MP4, WebM, MP3, M4A, WAV, OGG, and AAC are supported.");
                        return;
                      }
                      if (file.size > (isImage ? 10 : isAudio ? 20 : 100) * 1024 * 1024) {
                        setError(isImage ? "Each image must be 10 MB or smaller." : isAudio ? "Each soundtrack must be 20 MB or smaller." : "Each video must be 100 MB or smaller.");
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
                        const maxDurationSeconds = videoFormat === "short" ? 60 : 20 * 60;
                        if (!Number.isFinite(duration) || duration > maxDurationSeconds) {
                          setError(videoFormat === "short" ? "Shorts must be 60 seconds or shorter. Choose Long video for longer content." : "Long videos must be 20 minutes or shorter.");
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

          {/* LIVE NOW — active broadcasts appear automatically and disappear when ended */}
          {(liveView === "following" ? liveRooms.filter((room) => followingUserIds.includes(Number(room.host_id))) : liveRooms).length > 0 || liveView === "following" ? (
            <section aria-label="Live sekarang" className="mb-6 overflow-hidden rounded-2xl border border-rose-400/20 bg-gradient-to-br from-[#241522] via-[#111827] to-[#0c1422] p-4 sm:p-5">
              <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                <div><p className="text-[10px] font-extrabold uppercase tracking-[0.2em] text-rose-300">BLIN9 LIVE</p><h2 className="mt-1 text-lg font-bold text-white">{liveView === "following" ? "Following Live" : "Sedang Live sekarang"}</h2></div>
                <div className="flex items-center gap-2">
                  <button type="button" onClick={() => setLiveView("all")} className={`rounded-full px-3 py-2 text-[11px] font-semibold ${liveView === "all" ? "bg-rose-500/20 text-rose-100" : "text-slate-400"}`}>Semua</button>
                  <button type="button" onClick={() => setLiveView("following")} className={`rounded-full px-3 py-2 text-[11px] font-semibold ${liveView === "following" ? "bg-rose-500/20 text-rose-100" : "text-slate-400"}`}>Following</button>
                  <Link href="/live" className="text-xs font-semibold text-rose-200 hover:text-white">Lihat semua →</Link>
                </div>
              </div>
              {(liveView === "following" ? liveRooms.filter((room) => followingUserIds.includes(Number(room.host_id))) : liveRooms).length === 0 ? (
                <p className="rounded-xl border border-white/10 bg-black/20 p-4 text-sm text-slate-400">Belum ada akun yang kamu ikuti sedang Live.</p>
              ) : (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
                {(liveView === "following" ? liveRooms.filter((room) => followingUserIds.includes(Number(room.host_id))) : liveRooms).map((room) => (
                  <Link key={room.id} href={"/live?room=" + encodeURIComponent(room.id)} className="flex min-w-0 items-center gap-3 rounded-xl border border-rose-300/15 bg-black/25 p-3 transition hover:border-rose-300/40 hover:bg-black/35">
                    <span className="grid h-11 w-11 shrink-0 place-items-center overflow-hidden rounded-full border border-rose-300/25 bg-rose-500/10">
                      {room.host_avatar ? <Image src={room.host_avatar} alt="" width={44} height={44} unoptimized className="h-full w-full object-cover" /> : <span className="text-sm font-bold text-rose-100">{getInitials(room.host_name || "BL")}</span>}
                    </span>
                    <span className="min-w-0 flex-1"><span className="block truncate text-sm font-bold text-white">{room.title}</span><span className="mt-1 block truncate text-xs text-slate-400">{room.host_name}</span></span>
                    <span className="shrink-0 rounded-full border border-red-300/25 bg-red-500/15 px-2.5 py-1 text-[9px] font-black uppercase tracking-wider text-red-200">● Live</span>
                  </Link>
                ))}
              </div>
              )}
            </section>
          ) : null}

          {/* POSTS */}

          {/* POST LIST */}
          {posts.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-white/15 bg-[#0c1422]/70 px-5 py-14 text-center">
              <div className="mx-auto grid h-14 w-14 place-items-center rounded-2xl border border-blue-400/20 bg-blue-500/10 text-2xl text-blue-300">
                ▣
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
                        <div className="grid h-11 w-11 shrink-0 place-items-center overflow-hidden rounded-full border border-blue-400/30 bg-blue-500/10 text-sm font-bold text-blue-200">
                          {post.publisher_type === "personal" && post.author_avatar_url ? <Image src={post.author_avatar_url} alt="" width={44} height={44} unoptimized className="h-full w-full object-cover" /> : initials}
                        </div>

                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            {post.publisher_type === "personal" && post.author_username ? (
                              <Link href={"/u/" + encodeURIComponent(post.author_username)} className="truncate text-sm font-bold text-white hover:text-cyan-300">
                                {postPublisher}
                              </Link>
                            ) : (
                              <h3 className="truncate text-sm font-bold text-white">{postPublisher}</h3>
                            )}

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

                      {/* MEDIA ATTACHMENTS */}
                      {Array.isArray(post.media) && post.media.length > 0 && (
                        <div className={`blin9-feed-media mt-4 grid gap-3 ${post.media_layout === "single" ? "grid-cols-1" : post.media_layout === "split" ? "grid-cols-2" : "grid-cols-1 sm:grid-cols-2"}`}>
                          {post.media.map((media) => (
                            <div key={media.id} className="blin9-feed-media-item overflow-hidden rounded-xl border border-white/10 bg-black/20">
                              {media.type === "video" ? (
                                <FeedVideo src={media.playbackUrl || media.url} fallbackSrc={media.url} poster={media.thumbnailUrl} captions={media.transcriptUrl} />
                              ) : media.type === "audio" ? (
                                <div className="border-t border-cyan-300/15 bg-cyan-300/[0.045] p-4"><div className="mb-2 flex items-center gap-2"><span className="grid h-8 w-8 place-items-center rounded-full bg-cyan-300/15 text-cyan-200">♫</span><div><p className="text-xs font-bold text-cyan-100">Creator music / soundtrack</p><p className="text-[10px] text-slate-400">Audio terlampir pada postingan</p></div></div><audio src={media.audioPlaybackUrl || media.url} controls preload="metadata" className="h-9 w-full" /></div>
                              ) : (
                                // eslint-disable-next-line @next/next/no-img-element
                                <img src={media.url} alt="BLIN9 Feed attachment" loading="lazy" className="blin9-feed-image w-full object-contain" />
                              )}
                            </div>
                          ))}
                        </div>
                      )}

                      {/* CAPTION — directly below media, like a creator feed */}
                      {(post.title || post.content) && (
                        <div className="mt-4">
                          {post.title && <h4 className="mb-2 text-base font-bold text-white">{post.title}</h4>}
                          <div className="break-words text-sm leading-7 text-slate-300">{renderRichText(post.content)}</div>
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
                                    ? "▣ Public Feed"
                                    : destination.type === "company" ? "Post" : destination.type}
                                </span>
                              )
                            )}
                          </div>
                        )}
                    </div>

                    {/* POST ACTIONS */}
                    <div className="blin9-feed-actions border-t border-white/[0.07] px-4 py-3 sm:px-5">
                      <div className="blin9-feed-actions-primary">
                        <button type="button" onClick={() => void toggleLike(post)}
                          className={`blin9-feed-action-button ${post.viewer_liked ? "is-liked" : ""}`}>
                          <span aria-hidden="true">{post.viewer_liked ? "♥" : "♡"}</span><span>Love</span><small>{post.like_count || 0}</small>
                        </button>
                        <button type="button" onClick={() => void toggleComments(String(post.id))}
                          className="blin9-feed-action-button">
                          <span aria-hidden="true">◌</span><span>Chat</span><small>{post.comment_count || 0}</small>
                        </button>
                        <button type="button" onClick={() => void sharePost(post)}
                          className="blin9-feed-action-button">
                          <span aria-hidden="true">↗</span><span>Share</span><small>{post.share_count || 0}</small>
                        </button>
                      </div>
                      <div className="blin9-feed-actions-secondary">
                        <button type="button" onClick={() => { setActivityOpen((v) => ({ ...v, [String(post.id)]: !v[String(post.id)] })); if (!commentsByPost[String(post.id)]) void loadComments(String(post.id)); }}>
                          View activity
                        </button>
                        <button type="button" onClick={() => void shareToInbox(post)}>✉ Send to inbox</button>
                        <button type="button" onClick={() => setReportTarget(reportTarget === String(post.id) ? null : String(post.id))}>Report</button>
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
                        <form onSubmit={(event) => { event.preventDefault(); void submitComment(String(post.id)); }} className="flex items-center gap-2 sm:flex-row">
                          <input
                            value={commentDrafts[String(post.id)] || ""}
                            onChange={(event) => setCommentDrafts((current) => ({ ...current, [String(post.id)]: event.target.value }))}
                            onKeyDown={(event) => {
                              if (event.key === "Enter" && !event.shiftKey) {
                                event.preventDefault();
                                void submitComment(String(post.id));
                                event.currentTarget.blur();
                              }
                            }}
                            enterKeyHint="send"
                            inputMode="text"
                            placeholder="Tulis komentar…"
                            maxLength={2000}
                            className={inputClass + " min-w-0 flex-1"}
                            aria-label="Tulis komentar"
                          />
                          <button type="submit" disabled={!(commentDrafts[String(post.id)] || "").trim()}
                            aria-label="Kirim komentar"
                            className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-blue-600 text-lg font-bold text-white disabled:opacity-40">➤</button>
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

          {hasMore && (
            <div className="flex justify-center py-3">
              <button type="button" onClick={() => void loadMoreFeed()} disabled={loadingMore} className="rounded-xl border border-white/10 bg-white/[.04] px-6 py-3 text-xs font-bold text-slate-200 disabled:opacity-50">
                {loadingMore ? "Memuat konten…" : "Muat konten berikutnya"}
              </button>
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
                A social space to share stories, discover creators, and connect with people.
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
                    Shorts · Up to 60 sec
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
      <nav className="blin9-feed-mobile-nav fixed bottom-0 left-0 right-0 z-40 lg:hidden" aria-label="Main navigation">
        <div className="mx-auto grid max-w-3xl grid-cols-7 gap-1">
          <Link href="/feed" className="blin9-mobile-nav-link active"><span>▣</span><small>Feed</small></Link>
          <Link href="/connect" className="blin9-mobile-nav-link"><span>♧</span><small>Friends</small></Link>
          <Link href="/creator-studio" className="blin9-mobile-create"><span>+</span><small>Create</small></Link>
          <Link href="/clips" className="blin9-mobile-nav-link"><span>▤</span><small>Clips</small></Link>
          <Link href="/live" className="blin9-mobile-nav-link"><span className="text-rose-400">●</span><small>Live</small></Link>
          <Link href="/chat" className="blin9-mobile-nav-link"><span>✉</span><small>Inbox</small></Link>
          <Link href="/account" className="blin9-mobile-nav-link"><span>◉</span><small>Profile</small></Link>
        </div>
      </nav>
      <div className="blin9-feed-mobile-nav-spacer lg:hidden" aria-hidden="true" />
    </main>
  );
}
