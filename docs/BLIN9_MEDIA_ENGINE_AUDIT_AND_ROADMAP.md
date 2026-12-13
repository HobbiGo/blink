# BLIN9 Media Engine — Preview Audit & Implementation Plan

Audit target: `feature/blin9-social-only-preview-20261213`
Audited branch head: `0e3bc0d2faa92b1dd7a2b9753510335138ea122d`
Scope: additive Preview work only. Do not modify `main`, Production database, or Production R2.

## Executive result

BLIN9 already has a shared media foundation, but it is not yet a complete creator-scale Media Engine. The current upload flow is direct-to-private-R2 with a short-lived signed PUT URL, followed by an R2 HEAD check and a Neon `media_assets` row. Feed attachments reference those assets. This is a useful foundation to extend rather than replace.

The current code does **not** establish that BLIN9 is ready for high-volume creator workloads. No deployment, database migration, concurrency/load test, or browser/device test was performed as part of this static repository audit.

## Verified current implementation

- `POST /api/media/upload` authenticates the user, accepts a fixed MIME allowlist, and issues a five-minute signed R2 PUT URL.
- Current per-file limits in that route: image 10 MB, video 100 MB, audio 20 MB, Meet documents 25 MB.
- `POST /api/media/complete` checks R2 object length and Content-Type with `HeadObject`, then inserts metadata into `media_assets`.
- `GET /api/media/[mediaId]` checks application-level access before issuing a short-lived signed R2 GET URL.
- Feed posts attach at most five media IDs and use `feed_post_media`.
- Feed GET currently uses bounded LIMIT/OFFSET pagination (maximum page size 50), not keyset/cursor pagination.
- Creator Studio currently has ideation/quick-publish entry points and a basic photo editor area; the audited code does not establish a persistent project/draft/autosave workspace.
- The repository package manifest includes the AWS S3 SDK and LiveKit packages. No media transcoding/thumbnail worker or queue consumer was identified in the audited tree.
- The repository tree has no npm, pnpm, or yarn lockfile. Dependency reproducibility is therefore not established.
- A Feed audio migration exists, but the repository documentation says it must be applied to Preview before audio attachments can be relied upon. Do not assume it has been applied.

## Gaps and risks to close

1. **Upload reservation and concurrency safety** — the current API creates a signed URL but does not persist a server-side upload-intent record before the client uploads. Add intent ownership, expiry, one-time completion, and cleanup tracking.
2. **Server-side media validation** — completion verifies size and declared Content-Type, but there is no server-side media probing for actual codec/container, dimensions, duration, or safe decode.
3. **Video processing** — no verified asynchronous transcoding pipeline, adaptive renditions, poster/thumbnail generation, retry policy, or dead-letter handling was found.
4. **Media variants** — the metadata model currently represents a source asset, not a family of derived renditions.
5. **Feed scale** — LIMIT/OFFSET works for bounded pages but can become expensive and unstable on deep feeds. Move to indexed keyset pagination with a stable composite cursor after preserving current query filters and response compatibility.
6. **Creator workspace** — add durable creator projects/drafts, autosave with optimistic concurrency, project asset associations, and restore/edit workflows.
7. **Abuse and cost controls** — add per-user concurrent upload quotas, daily byte budgets, request throttling, orphan-object cleanup, and usage visibility. These are resource-protection controls, not arbitrary post-count limits.
8. **Operational readiness** — add a queue/worker with bounded concurrency, retries, observability, storage lifecycle rules, and load tests. Do not run FFmpeg/transcoding inside a short-lived Vercel request.
9. **Build reproducibility** — generate and commit the correct lockfile only after confirming the project's package manager and current dependency tree.

## Target architecture

- One shared Media API and one private R2 source-of-truth for original uploads.
- Persist an upload intent before issuing a signed URL; bind completion to the authenticated owner and intent.
- Keep source objects immutable. Store each generated thumbnail/rendition as a child variant linked to the source asset.
- Process media asynchronously outside request handlers. Use a queue with idempotent jobs, bounded worker concurrency, retry/backoff, and failure visibility.
- Store project drafts separately from published Feed posts. A creator project can produce a Short, long-form video, or multimedia post without creating a separate upload/storage engine.
- Use cursor-based Feed pagination and lazy media loading; retain current access checks for every media read.
- Enforce fair-use capacity controls (active uploads, upload bytes, processing concurrency, and storage budgets) without arbitrary caps on how many posts a creator may publish.

## Safe implementation order

### Phase 1 — Preview schema and upload integrity
- Rehearse additive Preview-only migrations.
- Add upload-intent records and one-time completion semantics.
- Add media-variant metadata and creator-project/draft tables.
- Verify ownership, expiry, duplicate completion, and rollback behavior.

### Phase 2 — Processing pipeline
- Select and configure a real processing runtime (Cloudflare Stream or a separately operated worker).
- Probe uploads server-side; generate thumbnails and device-appropriate renditions.
- Publish processing status to the Creator Studio and only expose ready variants to viewers.
- Test retry, duplicate jobs, worker restarts, and simultaneous uploads.

### Phase 3 — Creator workspace
- Add project create/read/update/archive APIs.
- Autosave drafts with version checks and recovery.
- Associate existing media assets with projects; do not duplicate uploaded files.

### Phase 4 — Feed scale and presentation
- Add keyset pagination with stable ordering and matching indexes.
- Support Shorts, long-form, and multimedia presentation in the same Feed.
- Lazy-load media and select renditions based on playback/device capability.

### Phase 5 — Readiness
- Run lint/build/type checks and migration rehearsal.
- Test mobile upload, interrupted upload recovery, concurrent creators, private-media authorization, and playback.
- Run representative load tests and review R2/processing cost estimates.
- Only then consider Production rollout with a backup and explicit approval.

## Safety boundaries

- All code and migration work for this plan targets the Preview branch.
- Never point Preview at Production R2 credentials or Production database.
- Do not apply migrations to Production as part of this work.
- Do not claim scale readiness until load tests and real device/browser tests pass.

## Preview implementation update (13 Dec 2026)

The following work has since been added on `feature/blin9-social-only-preview-20261213`:

- Applied the additive Media Engine schema to the matching Neon Preview branch only.
- Upload preparation now creates an owner-bound `media_upload_intents` record before returning a signed R2 PUT URL.
- Upload completion verifies the intent owner, exact object key, filename, MIME type, expected size, expiry, and R2 HEAD metadata before inserting `media_assets`.
- Successful image/video uploads enqueue probe and thumbnail jobs; video uploads also enqueue transcode jobs.
- Added owner-scoped Creator Project media attachment APIs and a Creator Workspace UI for project creation, draft editing, autosave, media upload/attachment, and archive.
- Added a separate FFmpeg/ffprobe background worker container. It claims jobs with `FOR UPDATE SKIP LOCKED`, retries failures, creates thumbnails and MP4 playback variants, and writes variant records only after the R2 object upload succeeds.
- Added authenticated media-variant delivery and Feed playback/poster URLs for ready variants.
- Added stable keyset pagination to the Feed API and a manual “load more” control. Existing offset parameters remain supported for compatibility.
- Added a matching Feed cursor-order index to the Preview schema.

### Still gated / not yet verified

- The background worker source and Dockerfile are committed, but the worker service has not been provisioned or started. It must be configured with Preview-only Neon and R2 credentials before processing can begin.
- No FFmpeg worker execution, upload round-trip, media playback, concurrency/load, or browser/mobile test has been performed.
- R2 CORS must permit the exact Preview application origin for browser PUT uploads; verify this against the Preview bucket before testing.
- CI typecheck/build is being re-run after the latest type fixes. Do not treat the Vercel Preview deployment as ready until the CI and deployment results are green.
- No Production database, R2 bucket, Vercel Production deployment, or main branch changes were made.
