# BLIN9 Preview migration order

This document records the dependency order for the BLIN9 Creator and Feed migration batch in the branch `fix/blin9-mobile-social-navigation-20261214`.

> **Preview only. Do not run this sequence against Production.** This is an operator checklist, not an automatic migration runner. Confirm the selected Neon project and branch before applying any SQL.

## Prerequisites

1. Select the Neon **Preview** branch, not Production.
2. Confirm the existing baseline schema is present: `public.users`, `public.feed_posts`, and the Feed/profile tables referenced by the application.
3. Apply the earlier baseline media/module migrations in the order documented in [cloudflare-r2-media.md](./cloudflare-r2-media.md), where required by the selected Preview database.
4. Record each migration filename and completion time in the Preview change log. Do not infer that a migration ran merely because its SQL file exists in Git.

## Creator and Feed migration order

Apply the following files in this dependency order. Do not sort this batch alphabetically: the audio and Auto Cut migrations alter `media_processing_jobs`, which is created by the Media Engine foundation migration.

1. `20261213_blin9_social_feed_alignment.sql` — adds Feed visibility and aligns the media/Feed attachment tables.
2. `20261213_creator_live_studio.sql` — creates the Live room, chat, and engagement tables.
3. `20261213_media_engine_foundation.sql` — creates upload intents, media variants, processing jobs, creator projects, and project-media associations. It requires `users`, `media_assets`, and `feed_posts`.
4. `20261213_media_probe_metadata.sql` — adds media dimensions and duration metadata.
5. `20261213_media_audio_metadata.sql` — adds the audio-stream metadata flag.
6. `20261213_feed_audio_attachments.sql` — expands the media type constraint to support audio attachments.
7. `20261213_media_audio_captions.sql` — extends the processing-job type constraint for audio normalization and transcription.
8. `20261213_media_auto_cut.sql` — extends the processing-job type constraint for Auto Cut.
9. `20261213_feed_media_layout.sql` — adds the Feed media-layout preference.
10. `20261213_live_room_starting_status.sql` — aligns the Live room lifecycle constraint with the API.
11. `20261213_creator_ai_image_quota.sql` — creates the per-user daily Creator AI image quota table.

## Verification before enabling features

- Confirm every migration completed successfully on Preview.
- Inspect the resulting table and column definitions; do not rely only on a successful SQL editor response.
- Confirm existing `feed_posts`, `feed_post_media`, and `media_assets` rows remain present.
- Confirm `media_processing_jobs` accepts only the intended job types and has its expected columns and indexes.
- Test upload intent ownership, expiry, one-time completion, and media delivery access using test accounts and test files.
- Test Creator draft save/load/publish and verify the published post appears in Feed.
- Test Live room creation, token issuance, room lifecycle, chat, likes, and loves with Preview credentials.
- If a migration fails, stop. Do not continue with dependent migrations or attempt a Production workaround.

## Important limitations

The existence of these SQL files does not prove that they have been applied to Neon Preview. A successful TypeScript/lint/build CI run does not test database migrations, R2 credentials, browser uploads, or LiveKit connectivity.
