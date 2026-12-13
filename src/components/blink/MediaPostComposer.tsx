"use client";

import React, { useEffect, useState } from "react";

interface UploadedMedia {
  id: number | string;
  media_type: "image" | "video" | string;
  public_url: string;
  original_filename?: string;
}

interface MediaPostComposerProps {
  onSuccess?: () => void;
  onClose?: () => void;
}

function readMediaDimensions(
  file: File
): Promise<{ width: number | null; height: number | null; durationMs: number | null }> {
  return new Promise((resolve) => {
    const objectUrl = URL.createObjectURL(file);

    if (file.type.startsWith("video/")) {
      const video = document.createElement("video");
      video.preload = "metadata";
      video.onloadedmetadata = () => {
        const width = video.videoWidth || null;
        const height = video.videoHeight || null;
        const durationMs = Number.isFinite(video.duration)
          ? Math.round(video.duration * 1000)
          : null;
        URL.revokeObjectURL(objectUrl);
        resolve({ width, height, durationMs });
      };
      video.onerror = () => {
        URL.revokeObjectURL(objectUrl);
        resolve({ width: null, height: null, durationMs: null });
      };
      video.src = objectUrl;
      return;
    }

    if (file.type.startsWith("image/")) {
      const img = new Image();
      img.onload = () => {
        const width = img.naturalWidth || null;
        const height = img.naturalHeight || null;
        URL.revokeObjectURL(objectUrl);
        resolve({ width, height, durationMs: null });
      };
      img.onerror = () => {
        URL.revokeObjectURL(objectUrl);
        resolve({ width: null, height: null, durationMs: null });
      };
      img.src = objectUrl;
      return;
    }

    URL.revokeObjectURL(objectUrl);
    resolve({ width: null, height: null, durationMs: null });
  });
}

export default function MediaPostComposer({
  onSuccess,
  onClose,
}: MediaPostComposerProps) {
  const [title, setTitle] = useState("");
  const [content, setContent] = useState("");
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [uploadedMedia, setUploadedMedia] = useState<UploadedMedia | null>(null);

  const [uploadingMedia, setUploadingMedia] = useState(false);
  const [publishingPost, setPublishingPost] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!selectedFile) {
      setPreviewUrl(null);
      return;
    }
    const url = URL.createObjectURL(selectedFile);
    setPreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [selectedFile]);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setError(null);
    setUploadedMedia(null);
    const file = e.target.files?.[0] || null;
    setSelectedFile(file);
  };

  const handleUploadMedia = async (): Promise<UploadedMedia | null> => {
    if (!selectedFile) return uploadedMedia;
    if (uploadedMedia) return uploadedMedia;

    setUploadingMedia(true);
    setError(null);

    try {
      const dimensions = await readMediaDimensions(selectedFile);

      // 1. Minta presigned URL dari /api/media/upload
      const uploadRes = await fetch("/api/media/upload", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          filename: selectedFile.name,
          mimeType: selectedFile.type,
          sizeBytes: selectedFile.size,
          category: "feed",
        }),
      });
      const uploadData = await uploadRes.json();
      if (!uploadRes.ok || !uploadData.success || !uploadData.uploadUrl) {
        throw new Error(uploadData.error || "Gagal membuat URL upload.");
      }

      // 2. Upload langsung ke Cloudflare R2 via PUT
      const putRes = await fetch(uploadData.uploadUrl, {
        method: "PUT",
        headers: {
          "Content-Type": selectedFile.type,
        },
        body: selectedFile,
      });
      if (!putRes.ok) {
        throw new Error("Gagal mengunggah file ke storage R2.");
      }

      // 3. Finalisasi metadata di /api/media/complete
      const completeRes = await fetch("/api/media/complete", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          intentId: uploadData.intentId,
          width: dimensions.width,
          height: dimensions.height,
          durationMs: dimensions.durationMs,
        }),
      });
      const completeData = await completeRes.json();
      if (!completeRes.ok || !completeData.success || !completeData.media) {
        throw new Error(completeData.error || "Gagal menyimpan aset media.");
      }

      setUploadedMedia(completeData.media);
      return completeData.media;
    } catch (err) {
      setError(err instanceof Error ? err.message : "Upload media gagal.");
      return null;
    } finally {
      setUploadingMedia(false);
    }
  };

  const handlePublish = async (e: React.FormEvent) => {
    e.preventDefault();
    if (publishingPost || uploadingMedia) return;

    setError(null);
    const mediaAsset = selectedFile ? await handleUploadMedia() : uploadedMedia;
    if (selectedFile && !mediaAsset) {
      return;
    }

    if (!content.trim() && !mediaAsset) {
      setError("Isi caption atau pilih foto/video terlebih dahulu.");
      return;
    }

    setPublishingPost(true);
    try {
      const res = await fetch("/api/feed", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: title.trim() || undefined,
          content: content.trim(),
          mediaIds: mediaAsset ? [mediaAsset.id] : [],
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || "Gagal menerbitkan postingan.");
      }

      setTitle("");
      setContent("");
      setSelectedFile(null);
      setUploadedMedia(null);
      onSuccess?.();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Gagal menerbitkan postingan."
      );
    } finally {
      setPublishingPost(false);
    }
  };

  const isBusy = uploadingMedia || publishingPost;

  return (
    <div className="mx-auto w-full max-w-md rounded-2xl border border-neutral-800 bg-neutral-900 p-4 text-white">
      <div className="mb-4 flex items-center justify-between border-b border-neutral-800 pb-2.5">
        <h2 className="text-sm font-bold">Buat Postingan BLIN9</h2>
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            className="rounded px-2 py-1 text-xs text-neutral-400 hover:bg-neutral-800 hover:text-white"
          >
            Tutup
          </button>
        )}
      </div>

      <form onSubmit={handlePublish} className="space-y-3.5">
        <div>
          <label className="mb-1 block text-xs font-medium text-neutral-300">
            Judul (opsional)
          </label>
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Judul singkat..."
            className="w-full rounded-xl bg-neutral-800 px-3.5 py-2 text-xs text-white placeholder-neutral-400 outline-none focus:ring-1 focus:ring-white/40"
          />
        </div>

        <div>
          <label className="mb-1 block text-xs font-medium text-neutral-300">
            Caption
          </label>
          <textarea
            rows={3}
            value={content}
            onChange={(e) => setContent(e.target.value)}
            placeholder="Tulis sesuatu untuk feed BLIN9..."
            className="w-full rounded-xl bg-neutral-800 px-3.5 py-2 text-xs text-white placeholder-neutral-400 outline-none focus:ring-1 focus:ring-white/40"
          />
        </div>

        <div>
          <label className="mb-1 block text-xs font-medium text-neutral-300">
            Foto / Video (JPG, PNG, WebP, MP4, WebM, MOV — maks 100 MB)
          </label>
          <input
            type="file"
            accept="image/jpeg,image/png,image/webp,video/mp4,video/webm,video/quicktime"
            onChange={handleFileChange}
            className="block w-full text-xs text-neutral-300 file:mr-3 file:rounded-full file:border-0 file:bg-white/15 file:px-3.5 file:py-1.5 file:text-xs file:font-semibold file:text-white hover:file:bg-white/25"
          />
        </div>

        {previewUrl && selectedFile && (
          <div className="overflow-hidden rounded-xl border border-neutral-800 bg-black">
            {selectedFile.type.startsWith("video/") ? (
              <video
                src={previewUrl}
                controls
                playsInline
                className="max-h-60 w-full object-contain"
              />
            ) : (
              <img
                src={previewUrl}
                alt="Preview media"
                className="max-h-60 w-full object-contain"
              />
            )}
          </div>
        )}

        {error && (
          <p className="rounded-xl bg-rose-950/70 px-3 py-2 text-xs text-rose-300">
            {error}
          </p>
        )}

        <button
          type="submit"
          disabled={isBusy}
          className="w-full rounded-full bg-white py-2.5 text-xs font-bold text-neutral-950 transition hover:bg-neutral-200 disabled:opacity-40"
        >
          {uploadingMedia
            ? "Mengunggah media ke R2..."
            : publishingPost
              ? "Menerbitkan..."
              : "Publish Postingan"}
        </button>
      </form>
    </div>
  );
}
