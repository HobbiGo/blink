# BLIN9 Creator Workflow — implementation notes

Target: `feature/blin9-social-only-preview-20261213` and Neon Preview only.

## Implemented in this work batch

- Feed composer supports safe, text-only formatting tokens for headings, bold, italic, underline, and lists. Feed rendering converts the supported tokens to React elements; it does not inject user HTML.
- Creators can choose automatic, single-column, or two-column Feed media layouts; the selection is stored on each post.
- Live viewing now offers Auto, two-side split, and single-focus layouts, including a track selector when multiple camera/screen-share tracks are present.
- Feed video selection now supports Shorts (up to 60 seconds) and long-form uploads (up to 20 minutes), while retaining the existing 100 MB upload cap for the 512 MB worker environment.
- Creator Workspace now loads the full saved project data and its attached media, not only project metadata.
- Creator Workspace supports batch media uploads, inline audio/video/image previews, a private My Audio Library for user-owned uploads, and reordering of source media before publishing.
- Creator Workspace supports public/private project publishing into Feed. The publish API checks project ownership, media ownership, attachment count, and project state in one transaction. Private scripts/production notes are not copied into the public caption.
- Media completion queues audio normalization for audio assets.
- When `OPENAI_API_KEY` is configured on the app, audio/video completion also queues speech-to-text. The worker extracts a low-bitrate mono audio track, requests timestamped segments, stores a WebVTT variant in private R2, and Feed exposes the subtitle track when ready.
- Feed audio players use the normalized MP3 variant when available and fall back to the original upload until processing completes.
- Added user-triggered Auto Cut: the project endpoint queues a silence-detection job, the worker removes detected silent intervals, and Feed prefers the resulting `auto-cut-mp4` variant when it is ready. The original upload remains unchanged.
- Added AI Selfie image editing behind the server-side OpenAI image API, with explicit photo-processing consent, a 3-request daily per-user quota, and prompts that preserve identity and physical proportions. Creators can now explicitly save a generated result to a selected editable Creator Project; the browser uses the existing signed R2 upload flow and owner-checked project-media API. Nothing is uploaded without the creator pressing Save.
- Media delivery now returns 404 for a requested variant that is not ready instead of silently serving the original file under the wrong variant URL.
- Worker shutdown stops claiming new jobs and waits for the current job before closing its database and R2 clients.
- Preview migrations `20261213_media_audio_captions.sql`, `20261213_media_probe_metadata.sql`, `20261213_feed_media_layout.sql`, `20261213_creator_ai_image_quota.sql`, `20261213_media_auto_cut.sql`, and `20261213_media_audio_metadata.sql` were applied to Neon Preview branch `br-twilight-tree-bi356mp6`.
- Render Blueprint declares `OPENAI_API_KEY` as a manual secret for the Preview worker. Do not paste the key into chat.

## Configuration gates

- Automatic captions require `OPENAI_API_KEY` in both Vercel Preview (so upload completion queues transcription) and the Render Media Processor (so the worker can call the transcription API). AI Selfie requires the key in Vercel Preview only.
- Render Media Processor is still not provisioned. Queue jobs will remain queued until a worker service is created and configured with Preview-only Neon and R2 credentials.
- Render Free can sleep after inactivity. It is suitable for development and manual testing, not guaranteed always-on processing.
- R2 CORS must allow the exact Preview application origin for browser uploads and subtitle playback.

## Still not implemented in this batch

- Full multi-track timeline editor with actual rendered trims, transitions, and export. Current Creator Workspace supports media ordering, but it does not yet render a final edited video.
- Advanced Auto Cut controls (manual silence threshold, previewing/removing individual detected segments) are not yet implemented; current Auto Cut uses a conservative fixed silence threshold.
- Full multi-track timeline editor with rendered trims, transitions, audio mixing, and final export remains outstanding. Current media ordering and Auto Cut are separate features; no fake export button is exposed.
- A curated music catalogue with verified commercial-use licensing. User-owned audio uploads and normalized playback are supported; no copyrighted catalogue is bundled.
- Adaptive HLS/DASH streaming and multiple bitrate renditions. Current video processing remains one bounded MP4 variant. This should be introduced only with a worker capacity plan and playback delivery support for playlists/segments; the current Render Free worker is not a safe target for multi-rendition encoding.
- Final multi-device, concurrency, and end-to-end testing. Per request, testing is deferred until the related feature work is complete.

## Safety boundaries

- Do not merge to `main`.
- Do not change Production Vercel, Production Neon, or Production R2.
- Keep all credentials in the corresponding provider's secret settings, never in Git or chat.
