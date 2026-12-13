"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";

export interface FeedMediaItem {
  id: number | string;
  media_type: "image" | "video" | string;
  mime_type?: string | null;
  public_url: string;
  width?: number | null;
  height?: number | null;
  duration_ms?: number | null;
  position?: number;
}

export interface FeedPostItem {
  id: number | string;
  author_id: number | string;
  author_name?: string | null;
  author_email?: string | null;
  title?: string | null;
  content: string;
  post_type: string;
  published_at?: string | null;
  created_at?: string;
  media: FeedMediaItem[];
  likes_count: number;
  liked_by_me: boolean;
  comments_count: number;
}

interface FeedCommentItem {
  id: number | string;
  post_id: number | string;
  author_id: number | string;
  author_name?: string | null;
  author_email?: string | null;
  parent_id?: number | string | null;
  content: string;
  created_at: string;
}

interface VerticalFeedProps {
  initialPosts?: FeedPostItem[];
  onOpenComposer?: () => void;
  onOpenLive?: () => void;
}

export default function VerticalFeed({
  initialPosts = [],
  onOpenComposer,
  onOpenLive,
}: VerticalFeedProps) {
  const [posts, setPosts] = useState<FeedPostItem[]>(initialPosts);
  const [loading, setLoading] = useState<boolean>(initialPosts.length === 0);
  const [error, setError] = useState<string | null>(null);
  const [likingIds, setLikingIds] = useState<Record<string, boolean>>({});

  // State panel komentar
  const [activeCommentPostId, setActiveCommentPostId] = useState<
    number | string | null
  >(null);
  const [comments, setComments] = useState<FeedCommentItem[]>([]);
  const [commentsLoading, setCommentsLoading] = useState<boolean>(false);
  const [commentInput, setCommentInput] = useState<string>("");
  const [submittingComment, setSubmittingComment] = useState<boolean>(false);

  const containerRef = useRef<HTMLDivElement | null>(null);
  const videoRefs = useRef<Record<string, HTMLVideoElement | null>>({});

  const loadFeed = useCallback(async () => {
    try {
      setError(null);
      const res = await fetch("/api/feed?limit=20", { cache: "no-store" });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || "Failed to load feed.");
      }
      setPosts(Array.isArray(data.posts) ? data.posts : []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load feed.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (initialPosts.length === 0) {
      loadFeed();
    }
  }, [initialPosts.length, loadFeed]);

  // Auto-play video yang sedang aktif di layar
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const cards = Array.from(
      container.querySelectorAll<HTMLElement>("[data-feed-card]")
    );
    if (cards.length === 0) return;

    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          const postId = entry.target.getAttribute("data-post-id");
          if (!postId) return;
          const videoEl = videoRefs.current[postId];
          if (!videoEl) return;

          if (entry.isIntersecting && entry.intersectionRatio >= 0.65) {
            videoEl.play().catch(() => {});
          } else {
            videoEl.pause();
          }
        });
      },
      {
        root: container,
        threshold: [0.25, 0.65],
      }
    );

    cards.forEach((card) => observer.observe(card));
    return () => observer.disconnect();
  }, [posts]);

  const handleToggleLike = async (postId: number | string) => {
    const key = String(postId);
    if (likingIds[key]) return;

    setLikingIds((prev) => ({ ...prev, [key]: true }));

    setPosts((prev) =>
      prev.map((item) => {
        if (String(item.id) !== key) return item;
        const nextLiked = !item.liked_by_me;
        const nextCount = Math.max(
          0,
          Number(item.likes_count || 0) + (nextLiked ? 1 : -1)
        );
        return {
          ...item,
          liked_by_me: nextLiked,
          likes_count: nextCount,
        };
      })
    );

    try {
      const res = await fetch(`/api/feed/${postId}/like`, {
        method: "POST",
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || "Failed to toggle like.");
      }

      setPosts((prev) =>
        prev.map((item) =>
          String(item.id) === key
            ? {
                ...item,
                liked_by_me: Boolean(data.liked),
                likes_count: Number(data.likesCount ?? item.likes_count),
              }
            : item
        )
      );
    } catch {
      await loadFeed();
    } finally {
      setLikingIds((prev) => ({ ...prev, [key]: false }));
    }
  };

  const openComments = async (postId: number | string) => {
    setActiveCommentPostId(postId);
    setComments([]);
    setCommentsLoading(true);
    try {
      const res = await fetch(`/api/feed/${postId}/comments`, {
        cache: "no-store",
      });
      const data = await res.json();
      if (res.ok && data.success && Array.isArray(data.comments)) {
        setComments(data.comments);
      }
    } finally {
      setCommentsLoading(false);
    }
  };

  const handleSubmitComment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeCommentPostId || !commentInput.trim() || submittingComment) return;

    setSubmittingComment(true);
    try {
      const res = await fetch(`/api/feed/${activeCommentPostId}/comments`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ content: commentInput.trim() }),
      });
      const data = await res.json();
      if (res.ok && data.success && data.comment) {
        setComments((prev) => [...prev, data.comment]);
        setCommentInput("");
        setPosts((prev) =>
          prev.map((item) =>
            String(item.id) === String(activeCommentPostId)
              ? {
                  ...item,
                  comments_count: Number(
                    data.commentsCount ?? item.comments_count + 1
                  ),
                }
              : item
          )
        );
      }
    } finally {
      setSubmittingComment(false);
    }
  };

  if (loading) {
    return (
      <div className="flex h-[calc(100dvh-4rem)] w-full items-center justify-center bg-neutral-950 text-sm text-neutral-300">
        Memuat feed BLIN9...
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex h-[calc(100dvh-4rem)] w-full flex-col items-center justify-center gap-3 bg-neutral-950 p-6 text-center text-neutral-200">
        <p className="text-sm text-red-400">{error}</p>
        <button
          type="button"
          onClick={loadFeed}
          className="rounded-full bg-white px-4 py-2 text-xs font-semibold text-neutral-950"
        >
          Coba Lagi
        </button>
      </div>
    );
  }

  return (
    <div className="relative mx-auto h-[calc(100dvh-4rem)] w-full max-w-md overflow-hidden bg-neutral-950 text-white sm:rounded-2xl sm:border sm:border-neutral-800">
      {/* Top Bar */}
      <div className="pointer-events-none absolute top-0 right-0 left-0 z-20 flex items-center justify-between bg-gradient-to-b from-black/75 to-transparent px-4 py-3">
        <span className="text-sm font-bold tracking-wide">BLIN9 Feed</span>
        <div className="pointer-events-auto flex items-center gap-2">
          {onOpenLive && (
            <button
              type="button"
              onClick={onOpenLive}
              className="rounded-full bg-rose-600 px-3 py-1 text-xs font-semibold text-white hover:bg-rose-500"
            >
              Live
            </button>
          )}
          {onOpenComposer && (
            <button
              type="button"
              onClick={onOpenComposer}
              className="rounded-full bg-white/15 px-3 py-1 text-xs font-semibold text-white backdrop-blur hover:bg-white/25"
            >
              + Post
            </button>
          )}
        </div>
      </div>

      {/* Vertical Snap Feed */}
      <div
        ref={containerRef}
        className="h-full w-full snap-y snap-mandatory overflow-y-scroll scroll-smooth"
      >
        {posts.length === 0 ? (
          <div className="flex h-full flex-col items-center justify-center gap-3 px-6 text-center">
            <p className="text-sm text-neutral-400">
              Belum ada postingan di feed.
            </p>
            {onOpenComposer && (
              <button
                type="button"
                onClick={onOpenComposer}
                className="rounded-full bg-white px-4 py-2 text-xs font-semibold text-neutral-950"
              >
                Buat Postingan Pertama
              </button>
            )}
          </div>
        ) : (
          posts.map((post) => {
            const firstMedia = Array.isArray(post.media)
              ? post.media[0]
              : undefined;
            const authorLabel =
              post.author_name || post.author_email || `User #${post.author_id}`;

            return (
              <article
                key={post.id}
                data-feed-card
                data-post-id={String(post.id)}
                className="relative flex h-full w-full shrink-0 snap-start flex-col justify-end bg-neutral-900"
              >
                {/* Media Layer */}
                {firstMedia?.media_type === "video" ? (
                  <video
                    ref={(el) => {
                      videoRefs.current[String(post.id)] = el;
                    }}
                    src={firstMedia.public_url}
                    className="h-full w-full object-cover"
                    playsInline
                    loop
                    muted
                    controls
                  />
                ) : firstMedia?.public_url ? (
                  <img
                    src={firstMedia.public_url}
                    alt={post.title || post.content || "Feed media"}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-neutral-900 via-neutral-800 to-neutral-950 p-6">
                    <p className="text-center text-base font-medium leading-relaxed text-neutral-100">
                      {post.content}
                    </p>
                  </div>
                )}

                {/* Gradient Overlay */}
                <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/85 via-black/20 to-transparent" />

                {/* Right Action Column */}
                <div className="relative z-10 flex items-end justify-between gap-3 p-4 pb-6">
                  <div className="max-w-[78%] space-y-1.5">
                    <p className="text-sm font-bold text-white">@{authorLabel}</p>
                    {post.title && (
                      <p className="text-xs font-semibold text-neutral-200">
                        {post.title}
                      </p>
                    )}
                    <p className="line-clamp-3 text-xs leading-relaxed text-neutral-200">
                      {post.content}
                    </p>
                  </div>

                  <div className="flex flex-col items-center gap-4">
                    <button
                      type="button"
                      onClick={() => handleToggleLike(post.id)}
                      className="flex flex-col items-center gap-1"
                    >
                      <span
                        className={`flex h-11 w-11 items-center justify-center rounded-full text-lg backdrop-blur ${
                          post.liked_by_me
                            ? "bg-rose-600 text-white"
                            : "bg-black/50 text-white"
                        }`}
                      >
                        ♥
                      </span>
                      <span className="text-xs font-semibold">
                        {post.likes_count ?? 0}
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => openComments(post.id)}
                      className="flex flex-col items-center gap-1"
                    >
                      <span className="flex h-11 w-11 items-center justify-center rounded-full bg-black/50 text-lg text-white backdrop-blur">
                        💬
                      </span>
                      <span className="text-xs font-semibold">
                        {post.comments_count ?? 0}
                      </span>
                    </button>
                  </div>
                </div>
              </article>
            );
          })
        )}
      </div>

      {/* Comment Drawer */}
      {activeCommentPostId !== null && (
        <div className="fixed inset-0 z-40 flex items-end justify-center bg-black/60 sm:absolute">
          <div className="flex max-h-[75%] w-full max-w-md flex-col rounded-t-2xl bg-neutral-900 p-4 text-white">
            <div className="mb-3 flex items-center justify-between border-b border-neutral-800 pb-2">
              <h3 className="text-sm font-bold">Komentar</h3>
              <button
                type="button"
                onClick={() => setActiveCommentPostId(null)}
                className="rounded px-2 py-1 text-xs text-neutral-400 hover:bg-neutral-800 hover:text-white"
              >
                Tutup
              </button>
            </div>

            <div className="flex-1 space-y-3 overflow-y-auto py-1">
              {commentsLoading ? (
                <p className="py-6 text-center text-xs text-neutral-400">
                  Memuat komentar...
                </p>
              ) : comments.length === 0 ? (
                <p className="py-6 text-center text-xs text-neutral-400">
                  Belum ada komentar. Jadilah yang pertama!
                </p>
              ) : (
                comments.map((c) => (
                  <div
                    key={c.id}
                    className="rounded-xl bg-neutral-800/80 p-3 text-xs"
                  >
                    <p className="font-semibold text-neutral-200">
                      {c.author_name || c.author_email || `User #${c.author_id}`}
                    </p>
                    <p className="mt-1 whitespace-pre-line text-neutral-300">
                      {c.content}
                    </p>
                  </div>
                ))
              )}
            </div>

            <form
              onSubmit={handleSubmitComment}
              className="mt-3 flex items-center gap-2 border-t border-neutral-800 pt-3"
            >
              <input
                type="text"
                value={commentInput}
                onChange={(e) => setCommentInput(e.target.value)}
                placeholder="Tulis komentar..."
                className="flex-1 rounded-full bg-neutral-800 px-4 py-2 text-xs text-white placeholder-neutral-400 outline-none focus:ring-1 focus:ring-white/40"
              />
              <button
                type="submit"
                disabled={submittingComment || !commentInput.trim()}
                className="rounded-full bg-white px-4 py-2 text-xs font-semibold text-neutral-950 disabled:opacity-40"
              >
                {submittingComment ? "..." : "Kirim"}
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
