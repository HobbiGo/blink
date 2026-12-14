
"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import Blin9Logo from "@/components/Blin9Logo";
import Image from "next/image";
import AccountActivity from "@/components/AccountActivity";
import AccountActivity from "@/components/AccountActivity";

type Profile = {
  user_id: number;
  full_name: string | null;
  username: string | null;
  avatar_url: string | null;
  headline: string | null;
  bio: string | null;
  phone: string | null;
  country: string | null;
  city: string | null;
  website: string | null;
  timezone: string | null;
  visibility: "public" | "private" | "connections";
};

type ApiResponse = {
  success?: boolean;
  profile?: Profile;
  error?: string;
  message?: string;
};

type UsernameCheckResponse = {
  success?: boolean;
  username?: string;
  available?: boolean;
  error?: string;
  message?: string;
};

type UsernameStatus =
  | "idle"
  | "checking"
  | "available"
  | "taken"
  | "invalid"
  | "error";

const initialProfile: Profile = {
  user_id: 0,
  full_name: "",
  username: "",
  avatar_url: "",
  headline: "",
  bio: "",
  phone: "",
  country: "",
  city: "",
  website: "",
  timezone: "",
  visibility: "public",
};

const inputClass =
  "w-full rounded-xl border border-white/10 bg-[#0b1728] px-4 py-3 text-sm text-white outline-none transition placeholder:text-gray-600 focus:border-blue-500";

const labelClass = "mb-2 block text-sm font-medium text-gray-300";

export default function PersonalAccountPage() {
  const [profile, setProfile] = useState<Profile>(initialProfile);
  const [savedUsername, setSavedUsername] = useState("");
  const [savedVisibility, setSavedVisibility] =
    useState<Profile["visibility"]>("public");

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [copyMessage, setCopyMessage] = useState("");

  const [usernameStatus, setUsernameStatus] =
    useState<UsernameStatus>("idle");

  const [checkedUsername, setCheckedUsername] = useState("");

  const normalizedUsername = (profile.username || "")
    .trim()
    .toLowerCase();

  const usernameCanSave =
    normalizedUsername === "" ||
    (usernameStatus === "available" &&
      checkedUsername === normalizedUsername);

  const usernameChanged =
    normalizedUsername !== savedUsername;

  const visibilityChanged =
    profile.visibility !== savedVisibility;

  const profileUrl =
    typeof window !== "undefined" && savedUsername
      ? `${window.location.origin}/u/${encodeURIComponent(savedUsername)}`
      : "";

  const canViewPublicProfile =
    Boolean(savedUsername) &&
    savedVisibility === "public" &&
    !usernameChanged &&
    !visibilityChanged;

  useEffect(() => {
    let active = true;

    async function loadProfile() {
      try {
        const response = await fetch("/api/profile", {
          method: "GET",
          credentials: "same-origin",
          cache: "no-store",
        });

        const data: ApiResponse = await response.json();

        if (!response.ok) {
          throw new Error(
            data.error ||
              (response.status === 401
                ? "Please sign in to access your account."
                : "Unable to load your profile.")
          );
        }

        if (active && data.profile) {
          const loadedProfile = {
            ...initialProfile,
            ...data.profile,
          };

          setProfile(loadedProfile);
          setSavedUsername(
            (loadedProfile.username || "").trim().toLowerCase()
          );
          setSavedVisibility(loadedProfile.visibility);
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

    loadProfile();

    return () => {
      active = false;
    };
  }, []);

  // Live username availability checking
  useEffect(() => {
    if (loading) return;

    const username = normalizedUsername;

    if (!username) {
      setUsernameStatus("idle");
      setCheckedUsername("");
      return;
    }

    if (!/^[a-z0-9_]{3,30}$/.test(username)) {
      setUsernameStatus("invalid");
      setCheckedUsername("");
      return;
    }

    const controller = new AbortController();

    setUsernameStatus("checking");
    setCheckedUsername("");

    const timeout = setTimeout(async () => {
      try {
        const response = await fetch(
          `/api/profile/username?username=${encodeURIComponent(username)}`,
          {
            method: "GET",
            credentials: "same-origin",
            cache: "no-store",
            signal: controller.signal,
          }
        );

        const data: UsernameCheckResponse =
          await response.json();

        if (!response.ok || !data.success) {
          throw new Error(
            data.error || "Unable to check username."
          );
        }

        setCheckedUsername(username);
        setUsernameStatus(
          data.available ? "available" : "taken"
        );
      } catch (err) {
        if (controller.signal.aborted) return;

        setUsernameStatus("error");
        setCheckedUsername("");
      }
    }, 500);

    return () => {
      clearTimeout(timeout);
      controller.abort();
    };
  }, [normalizedUsername, loading]);

  function updateField(field: keyof Profile, value: string) {
    if (field === "username") {
      value = value.toLowerCase();
    }

    setProfile((current) => ({
      ...current,
      [field]: value,
    }));

    setMessage("");
    setError("");
    setCopyMessage("");
  }

  async function uploadAvatar(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    if (!["image/jpeg", "image/png", "image/webp", "image/gif"].includes(file.type)) { setError("Choose a JPG, PNG, WebP, or GIF image."); return; }
    if (file.size > 10 * 1024 * 1024) { setError("Profile photos must be 10 MB or smaller."); return; }
    setUploadingAvatar(true); setError(""); setMessage("");
    try {
      const prepareResponse = await fetch("/api/media/upload", { method: "POST", credentials: "same-origin", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ fileName: file.name, mimeType: file.type, sizeBytes: file.size, category: "avatar" }) });
      const prepareData = await prepareResponse.json();
      if (!prepareResponse.ok || !prepareData.success || !prepareData.upload) throw new Error(prepareData.error || "Unable to prepare photo upload.");
      const upload = prepareData.upload;
      const putResponse = await fetch(upload.uploadUrl, { method: "PUT", headers: upload.headers || { "Content-Type": file.type }, body: file });
      if (!putResponse.ok) throw new Error("Photo upload failed. Please try again.");
      const completeResponse = await fetch("/api/media/complete", { method: "POST", credentials: "same-origin", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ mediaId: upload.mediaId, objectKey: upload.objectKey, fileName: file.name, mimeType: file.type, sizeBytes: file.size, category: "avatar" }) });
      const completeData = await completeResponse.json();
      if (!completeResponse.ok || !completeData.success || !completeData.media?.public_url) throw new Error(completeData.error || "Unable to verify uploaded photo.");
      const saveResponse = await fetch("/api/profile", { method: "PATCH", credentials: "same-origin", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ avatar_url: completeData.media.public_url }) });
      const saveData: ApiResponse = await saveResponse.json();
      if (!saveResponse.ok || !saveData.success || !saveData.profile) throw new Error(saveData.error || "Photo uploaded but could not be saved to your profile.");
      setProfile((current) => ({ ...current, ...saveData.profile })); setMessage("Profile photo uploaded and saved.");
    } catch (err) { setError(err instanceof Error ? err.message : "Unable to upload profile photo."); }
    finally { setUploadingAvatar(false); }
  }
  async function copyProfileLink() {
    if (!profileUrl || !canViewPublicProfile) return;

    try {
      await navigator.clipboard.writeText(profileUrl);
      setCopyMessage("Profile link copied successfully.");
    } catch {
      setCopyMessage(
        "Unable to copy automatically. Please copy the URL manually."
      );
    }
  }

  async function saveProfile(
    event: React.FormEvent<HTMLFormElement>
  ) {
    event.preventDefault();

    if (
      normalizedUsername &&
      !/^[a-z0-9_]{3,30}$/.test(normalizedUsername)
    ) {
      setError(
        "Username must contain 3–30 lowercase letters, numbers, or underscores."
      );
      return;
    }

    if (!usernameCanSave) {
      setError(
        usernameStatus === "taken"
          ? "This username is already taken. Please choose another one."
          : "Please wait until your username availability has been confirmed."
      );
      return;
    }

    setSaving(true);
    setMessage("");
    setError("");
    setCopyMessage("");

    try {
      const response = await fetch("/api/profile", {
        method: "PATCH",
        credentials: "same-origin",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          full_name: profile.full_name,
          username: normalizedUsername,
          avatar_url: profile.avatar_url,
          headline: profile.headline,
          bio: profile.bio,
          phone: profile.phone,
          country: profile.country,
          city: profile.city,
          website: profile.website,
          timezone: profile.timezone,
          visibility: profile.visibility,
        }),
      });

      const data: ApiResponse = await response.json();

      if (!response.ok || !data.success || !data.profile) {
        throw new Error(
          data.error ||
            data.message ||
            "Failed to save profile."
        );
      }

      const updatedProfile = {
        ...initialProfile,
        ...data.profile,
      };

      setProfile(updatedProfile);

      setSavedUsername(
        (updatedProfile.username || "").trim().toLowerCase()
      );

      setSavedVisibility(updatedProfile.visibility);

      setMessage(
        "Your personal account has been updated successfully."
      );
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to save your profile."
      );
    } finally {
      setSaving(false);
    }
  }

  const initials =
    profile.full_name
      ?.trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((part) => part[0])
      .join("")
      .toUpperCase() || "BL";

  function renderUsernameStatus() {
    switch (usernameStatus) {
      case "checking":
        return (
          <p className="mt-2 flex items-center gap-2 text-xs text-blue-300">
            <span className="h-3 w-3 animate-spin rounded-full border border-blue-400 border-t-transparent" />
            Checking username availability...
          </p>
        );

      case "available":
        return (
          <p className="mt-2 text-xs text-green-400">
            ✓ @{normalizedUsername} is available.
          </p>
        );

      case "taken":
        return (
          <p className="mt-2 text-xs text-red-400">
            ✕ This username is already taken.
          </p>
        );

      case "invalid":
        return (
          <p className="mt-2 text-xs text-red-400">
            Username must contain 3–30 lowercase letters, numbers, or underscores.
          </p>
        );

      case "error":
        return (
          <p className="mt-2 text-xs text-yellow-400">
            Unable to check username. Please try again.
          </p>
        );

      default:
        return (
          <p className="mt-2 text-xs text-gray-500">
            3–30 characters. Lowercase letters, numbers, and underscores.
          </p>
        );
    }
  }

  if (loading) {
    return (
      <main className="min-h-screen bg-[#07111f] text-white flex items-center justify-center">
        <div className="text-center">
          <div className="mx-auto mb-4 h-9 w-9 animate-spin rounded-full border-2 border-blue-500 border-t-transparent" />
          <p className="text-sm text-gray-400">
            Loading your personal account...
          </p>
        </div>
      </main>
    );
  }

  return (
    <main className="min-h-[100dvh] bg-[#0b1220] text-[#f2efe9]">
      <header className="sticky top-0 z-30 border-b border-white/10 bg-[#0b1220]/95 backdrop-blur-xl">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2 px-4 py-3 sm:px-6">
          <Link href="/feed" aria-label="BLIN9 Feed" className="flex shrink-0 items-center">
            <Blin9Logo className="text-xl" />
          </Link>

          <nav aria-label="Account navigation" className="flex max-w-full flex-wrap items-center justify-end gap-1.5 text-[11px] sm:gap-3 sm:text-xs">
            <Link href="/feed" className="text-gray-400 transition hover:text-white">Feed</Link>
            <Link href="/invitations" className="text-gray-400 transition hover:text-white">Invitations</Link>

            <span className="whitespace-nowrap rounded-full border border-white/15 bg-[#141e32] px-2.5 py-1.5 text-[11px] font-bold text-[#dce3ee]">
              Personal Account
            </span>
          </nav>
        </div>
      </header>

      <div className="mx-auto max-w-7xl px-4 py-5 sm:px-6 sm:py-7">
        <AccountActivity />
        <section aria-label="Profile shortcuts" className="mb-5 grid gap-2.5 sm:grid-cols-3">
          <Link href="/feed?create=1" className="group rounded-2xl border border-white/10 bg-[#101a2e] p-4 transition hover:border-white/20 hover:bg-[#141e32]">
            <span className="grid h-10 w-10 place-items-center rounded-xl bg-blue-500/20 text-2xl text-blue-200">＋</span>
            <span className="mt-4 block text-sm font-bold text-white">Upload & Create</span>
            <span className="mt-1 block text-xs leading-5 text-slate-400">Share a photo, video, or update to Feed</span>
          </Link>
          <Link href="/feed" className="rounded-2xl border border-white/10 bg-[#101a2e] p-4 transition hover:border-white/20 hover:bg-[#141e32]">
            <span className="grid h-10 w-10 place-items-center rounded-xl bg-cyan-500/10 text-xl text-cyan-200">▣</span>
            <span className="mt-4 block text-sm font-bold text-white">My Feed</span>
            <span className="mt-1 block text-xs leading-5 text-slate-400">Return to the social stream</span>
          </Link>
          <Link href="/following" className="rounded-2xl border border-white/10 bg-[#101a2e] p-4 transition hover:border-white/20 hover:bg-[#141e32]">
            <span className="grid h-10 w-10 place-items-center rounded-xl bg-cyan-500/10 text-xl text-cyan-200">◎</span>
            <span className="mt-4 block text-sm font-bold text-white">Following</span>
            <span className="mt-1 block text-xs leading-5 text-slate-400">Manage the people you follow</span>
          </Link>
        </section>
        <div className="mb-5">
          <p className="text-[10px] font-extrabold tracking-[0.2em] text-[#9aa7bc]">
            ACCOUNT MANAGEMENT
          </p>

          <h1 className="mt-1 text-2xl font-black tracking-tight text-[#f2efe9] sm:text-3xl">
            Personal Account
          </h1>

          <p className="mt-2 max-w-2xl text-xs leading-5 text-[#9aa7bc] sm:text-sm">
            Manage your personal identity, profile information,
            contact details, and visibility across the BLIN9 ecosystem.
          </p>
        </div>

        <div className="grid gap-4 lg:grid-cols-[280px_minmax(0,1fr)]">
          <aside className="space-y-4">
            <section className="rounded-2xl border border-white/10 bg-[#101a2e] p-4 sm:p-5">
              <div className="flex flex-col items-center text-center">
                {profile.avatar_url ? (
                  <Image
                    src={profile.avatar_url}
                    alt="Profile avatar"
                    width={96}
                    height={96}
                    unoptimized
                    className="h-24 w-24 rounded-full border-2 border-blue-500/40 object-cover"
                  />
                ) : (
                  <div className="flex h-24 w-24 items-center justify-center rounded-full border-2 border-blue-500/40 bg-blue-500/15 text-2xl font-bold text-blue-300">
                    {initials}
                  </div>
                )}

                <h2 className="mt-4 text-lg font-semibold">
                  {profile.full_name || "Your Name"}
                </h2>

                <p className="mt-1 text-sm text-gray-500">
                  {profile.username
                    ? `@${profile.username}`
                    : "Username not set"}
                </p>

                <p className="mt-3 text-sm text-gray-400">
                  {profile.headline || "Your professional headline"}
                </p>
              </div>

              <div className="my-6 border-t border-white/10" />

              <div className="space-y-3 text-sm">
                <div className="flex justify-between gap-3">
                  <span className="text-gray-500">Account ID</span>
                  <span className="text-gray-300">
                    {profile.user_id}
                  </span>
                </div>

                <div className="flex justify-between gap-3">
                  <span className="text-gray-500">Visibility</span>
                  <span className="capitalize text-blue-300">
                    {profile.visibility}
                  </span>
                </div>

                <div className="flex justify-between gap-3">
                  <span className="text-gray-500">Location</span>
                  <span className="text-right text-gray-300">
                    {[profile.city, profile.country]
                      .filter(Boolean)
                      .join(", ") || "Not set"}
                  </span>
                </div>
              </div>
            </section>

            {/* Public Profile Link */}
            <section className="rounded-2xl border border-white/10 bg-[#101a2e] p-4">
              <div className="flex items-center justify-between gap-3">
                <h2 className="text-sm font-semibold text-white">
                  Public Profile Link
                </h2>

                <span
                  className={`rounded-full px-2.5 py-1 text-[10px] font-semibold ${
                    savedVisibility === "public"
                      ? "bg-green-500/10 text-green-400"
                      : "bg-yellow-500/10 text-yellow-400"
                  }`}
                >
                  {savedVisibility === "public"
                    ? "PUBLIC"
                    : savedVisibility.toUpperCase()}
                </span>
              </div>

              {savedUsername ? (
                <>
                  <p className="mt-3 text-xs leading-5 text-gray-400">
                    Your personal BLIN9 profile address.
                  </p>

                  <div className="mt-3 break-all rounded-xl border border-white/10 bg-[#07111f] p-3 text-xs text-blue-300">
                    {profileUrl}
                  </div>

                  {canViewPublicProfile ? (
                    <div className="mt-4 grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={copyProfileLink}
                        className="rounded-xl border border-white/10 px-3 py-3 text-xs font-semibold text-gray-200 transition hover:border-blue-400 hover:bg-blue-500/10"
                      >
                        Copy Link
                      </button>

                      <Link
                        href={`/u/${encodeURIComponent(savedUsername)}`}
                        target="_blank"
                        className="rounded-xl bg-blue-600 px-3 py-3 text-center text-xs font-semibold text-white transition hover:bg-blue-500"
                      >
                        View Profile
                      </Link>
                    </div>
                  ) : (
                    <p className="mt-3 rounded-lg bg-yellow-500/10 p-3 text-xs leading-5 text-yellow-300">
                      {usernameChanged
                        ? "Save your username changes to activate the updated profile link."
                        : visibilityChanged
                          ? "Save your visibility changes to update public access."
                          : savedVisibility === "connections"
                            ? "This profile is currently restricted to connections. Public access is not available yet."
                            : "This profile is private and cannot be viewed publicly."}
                    </p>
                  )}

                  {copyMessage && (
                    <p
                      role="status"
                      className="mt-3 text-xs text-green-400"
                    >
                      {copyMessage}
                    </p>
                  )}
                </>
              ) : (
                <p className="mt-3 text-xs leading-5 text-gray-400">
                  Set and save a username to create your personal BLIN9 profile link.
                </p>
              )}
            </section>

            <section className="rounded-2xl border border-white/10 bg-[#101a2e] p-4">
              <p className="text-sm font-semibold text-blue-300">
                BLIN9 Identity
              </p>

              <p className="mt-2 text-xs leading-5 text-gray-400">
                Your personal identity across BLIN9. Your profile photo and details appear with your posts and social activity.
              </p>
            </section>
          </aside>

          <form onSubmit={saveProfile} className="space-y-4">
            <section className="rounded-2xl border border-white/10 bg-[#101a2e] p-4 sm:p-5">
              <div className="mb-6">
                <h2 className="text-lg font-semibold">
                  Personal Information
                </h2>

                <p className="mt-1 text-sm text-gray-500">
                  Your basic identity and professional profile.
                </p>
              </div>

              <div className="grid gap-5 md:grid-cols-2">
                <div>
                  <label className={labelClass}>Full Name</label>

                  <input
                    className={inputClass}
                    value={profile.full_name || ""}
                    onChange={(e) =>
                      updateField("full_name", e.target.value)
                    }
                    maxLength={150}
                    required
                    placeholder="Your full name"
                  />
                </div>

                <div>
                  <label className={labelClass}>Username</label>

                  <input
                    className={inputClass}
                    value={profile.username || ""}
                    onChange={(e) =>
                      updateField("username", e.target.value)
                    }
                    maxLength={30}
                    minLength={3}
                    pattern="[a-z0-9_]+"
                    autoCapitalize="none"
                    autoCorrect="off"
                    spellCheck={false}
                    aria-describedby="username-status"
                    placeholder="your_username"
                  />

                  <div id="username-status" aria-live="polite">
                    {renderUsernameStatus()}
                  </div>
                </div>

                <div className="md:col-span-2">
                  <label className={labelClass}>Profile Photo</label>
                  <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
                    <div className="grid h-20 w-20 shrink-0 place-items-center overflow-hidden rounded-full border-2 border-blue-400/40 bg-blue-500/10 text-xl font-bold text-blue-200">
                      {profile.avatar_url ? <Image src={profile.avatar_url} alt="Profile photo preview" width={80} height={80} unoptimized className="h-full w-full object-cover" /> : initials}
                    </div>
                    <div className="min-w-0 flex-1">
                      <input className={inputClass} type="file" accept="image/jpeg,image/png,image/webp,image/gif" onChange={(event) => void uploadAvatar(event)} disabled={uploadingAvatar} aria-label="Upload profile photo from device" />
                      <p className="mt-2 text-xs text-gray-500">Choose a photo from your phone or computer. JPG, PNG, WebP, or GIF · max 10 MB.</p>
                      {uploadingAvatar && <p className="mt-2 text-xs text-blue-300">Uploading and saving photo…</p>}
                    </div>
                  </div>
                  <details className="mt-3">
                    <summary className="cursor-pointer text-xs text-slate-400">Use a photo URL instead</summary>
                    <input className={`${inputClass} mt-3`} type="url" value={profile.avatar_url || ""} onChange={(e) => updateField("avatar_url", e.target.value)} maxLength={2000} placeholder="https://example.com/avatar.jpg" />
                  </details>
                </div>

                <div className="md:col-span-2">
                  <label className={labelClass}>
                    Professional Headline
                  </label>

                  <input
                    className={inputClass}
                    value={profile.headline || ""}
                    onChange={(e) =>
                      updateField("headline", e.target.value)
                    }
                    maxLength={200}
                    placeholder="What do you do?"
                  />
                </div>

                <div className="md:col-span-2">
                  <label className={labelClass}>About / Bio</label>

                  <textarea
                    className={`${inputClass} min-h-32 resize-y`}
                    value={profile.bio || ""}
                    onChange={(e) =>
                      updateField("bio", e.target.value)
                    }
                    placeholder="Tell the BLIN9 community about yourself..."
                  />
                </div>
              </div>
            </section>

            <section className="rounded-2xl border border-white/10 bg-[#101a2e] p-4 sm:p-5">
              <div className="mb-6">
                <h2 className="text-lg font-semibold">
                  Contact Information
                </h2>

                <p className="mt-1 text-sm text-gray-500">
                  Your contact and location details.
                </p>
              </div>

              <div className="grid gap-5 md:grid-cols-2">
                <div>
                  <label className={labelClass}>Phone Number</label>

                  <input
                    className={inputClass}
                    type="tel"
                    value={profile.phone || ""}
                    onChange={(e) =>
                      updateField("phone", e.target.value)
                    }
                    maxLength={30}
                    placeholder="+62..."
                  />
                </div>

                <div>
                  <label className={labelClass}>Country</label>

                  <input
                    className={inputClass}
                    value={profile.country || ""}
                    onChange={(e) =>
                      updateField("country", e.target.value)
                    }
                    maxLength={100}
                    placeholder="Country"
                  />
                </div>

                <div>
                  <label className={labelClass}>City</label>

                  <input
                    className={inputClass}
                    value={profile.city || ""}
                    onChange={(e) =>
                      updateField("city", e.target.value)
                    }
                    maxLength={100}
                    placeholder="City"
                  />
                </div>

                <div>
                  <label className={labelClass}>Timezone</label>

                  <input
                    className={inputClass}
                    value={profile.timezone || ""}
                    onChange={(e) =>
                      updateField("timezone", e.target.value)
                    }
                    maxLength={100}
                    placeholder="Asia/Jakarta"
                  />
                </div>

                <div className="md:col-span-2">
                  <label className={labelClass}>
                    Personal Website
                  </label>

                  <input
                    className={inputClass}
                    type="url"
                    value={profile.website || ""}
                    onChange={(e) =>
                      updateField("website", e.target.value)
                    }
                    maxLength={255}
                    placeholder="https://yourwebsite.com"
                  />
                </div>
              </div>
            </section>

            <section className="rounded-2xl border border-white/10 bg-[#101a2e] p-4 sm:p-5">
              <div className="mb-6">
                <h2 className="text-lg font-semibold">
                  Profile Visibility
                </h2>

                <p className="mt-1 text-sm text-gray-500">
                  Choose who can see your personal profile.
                </p>
              </div>

              <div className="space-y-3">
                {[
                  {
                    value: "public",
                    title: "Public",
                    description:
                      "Your profile can be visible to everyone.",
                  },
                  {
                    value: "connections",
                    title: "Connections",
                    description:
                      "Your profile is visible to your connections.",
                  },
                  {
                    value: "private",
                    title: "Private",
                    description:
                      "Keep your profile private.",
                  },
                ].map((option) => (
                  <label
                    key={option.value}
                    className={`flex cursor-pointer items-start gap-3 rounded-xl border p-4 transition ${
                      profile.visibility === option.value
                        ? "border-blue-500/50 bg-blue-500/10"
                        : "border-white/10 bg-[#0b1728] hover:border-white/20"
                    }`}
                  >
                    <input
                      type="radio"
                      name="visibility"
                      value={option.value}
                      checked={profile.visibility === option.value}
                      onChange={() =>
                        updateField(
                          "visibility",
                          option.value
                        )
                      }
                      className="mt-1 accent-blue-500"
                    />

                    <span>
                      <span className="block text-sm font-medium">
                        {option.title}
                      </span>

                      <span className="mt-1 block text-xs text-gray-500">
                        {option.description}
                      </span>
                    </span>
                  </label>
                ))}
              </div>
            </section>

            {message && (
              <div
                role="status"
                className="rounded-xl border border-green-500/20 bg-green-500/10 p-4 text-sm text-green-300"
              >
                {message}
              </div>
            )}

            {error && (
              <div
                role="alert"
                className="rounded-xl border border-red-500/20 bg-red-500/10 p-4 text-sm text-red-300"
              >
                {error}
              </div>
            )}

            <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
              <button
                type="button"
                onClick={() => window.location.reload()}
                disabled={saving}
                className="rounded-xl border border-white/10 px-6 py-3 text-sm font-medium text-gray-300 transition hover:bg-white/5 disabled:opacity-50"
              >
                Discard Changes
              </button>

              <button
                type="submit"
                disabled={saving || !usernameCanSave}
                className="rounded-xl bg-blue-600 px-8 py-3 text-sm font-semibold text-white transition hover:bg-blue-500 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {saving
                  ? "Saving Changes..."
                  : usernameStatus === "checking"
                    ? "Checking Username..."
                    : "Save Changes"}
              </button>
            </div>
          </form>
        </div>

        <footer className="mt-12 border-t border-white/10 pt-6 text-center text-xs text-gray-600">
          BLIN9 — Global Business Ecosystem
        </footer>
      </div>
    </main>
  );
}
