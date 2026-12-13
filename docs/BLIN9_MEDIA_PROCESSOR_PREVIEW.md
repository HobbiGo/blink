# BLIN9 Media Processor (Preview deployment target)

This is a separate background worker. It must not run inside a Vercel request handler.

## What it does

- Claims rows from `media_processing_jobs` with PostgreSQL `FOR UPDATE SKIP LOCKED`.
- Downloads the private source object from R2.
- Uses FFmpeg/ffprobe to inspect image/video metadata, generate a JPEG thumbnail, and create an H.264/AAC MP4 playback variant.
- Writes immutable derived objects under `variants/{userId}/{mediaId}/...`.
- Upserts `media_asset_variants` only after the R2 upload succeeds.
- Retries failed jobs with a bounded delay and marks them failed after the configured attempt limit.
- Reclaims jobs left in processing for more than 15 minutes.

## Preview-only deployment

Create a separate Render Background Worker from the same GitHub repository and select the Preview branch:

`feature/blin9-social-only-preview-20261213`

- Dockerfile path: `workers/media-processor/Dockerfile`
- Docker build context: repository root
- No public HTTP port is required.
- Start command is defined by the Dockerfile.

Set these environment variables using Preview-only values:
- `DATABASE_URL`: connection string for Neon branch `preview/pr-6-feature/blin9-social-only-preview-20261213`, never the Production branch.
- `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET_NAME`: credentials and bucket dedicated to Preview.
- `R2_REGION`: optional, defaults to `auto`.
- `R2_ENDPOINT`: optional, defaults to the account R2 endpoint.
- `MEDIA_WORKER_POLL_MS`: optional, defaults to 4000.

Do not reuse Production database URLs or Production R2 credentials. Keep the worker stopped until all Preview-only variables are verified. The worker is intentionally not deployed or started by this repository change.

## Operational notes

- The source object remains private and unchanged.
- The worker creates a playback MP4 and thumbnail, but does not delete source uploads.
- This first worker version is a single-process queue consumer. Add capacity by running additional identical workers; row locking prevents duplicate job claims.
- Images and videos are the currently processed types. Audio remains an original source attachment.
- FFmpeg processing is resource-intensive; set an appropriate worker instance size and monitor memory, disk, and queue age before opening this to large traffic.
