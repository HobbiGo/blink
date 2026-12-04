# Cloudflare R2 media storage

## Vercel environment variables

Configure these values in the BLIN9 Vercel project for the environments that should accept uploads:

- `R2_ACCOUNT_ID`: Cloudflare account ID.
- `R2_ACCESS_KEY_ID`: R2 S3 API access key ID.
- `R2_SECRET_ACCESS_KEY`: R2 S3 API secret access key. Keep server-side only.
- `R2_BUCKET_NAME`: bucket name (currently planned as `BLIN9-media`).
- `R2_ENDPOINT`: `https://<ACCOUNT_ID>.r2.cloudflarestorage.com`.
- `R2_REGION`: `auto`.
- `R2_PUBLIC_URL`: public custom domain mapped to the bucket, without a trailing slash.

Never add R2 credentials to variables prefixed with `NEXT_PUBLIC_`.

## Bucket CORS

Add a bucket CORS policy that permits `PUT` from the actual BLIN9 production origin and any explicitly used development origin. Permit the `Content-Type` request header and expose `ETag` if the client needs it. Do not use a wildcard origin for production.

Example shape (replace the origins with the exact BLIN9 origins):

```json
[
  {
    "AllowedOrigins": ["https://YOUR-BLIN9-DOMAIN"],
    "AllowedMethods": ["PUT"],
    "AllowedHeaders": ["Content-Type"],
    "ExposeHeaders": ["ETag"],
    "MaxAgeSeconds": 3600
  }
]
```

## Database

Apply the schema migrations to the BLIN9 Neon database in dependency order before enabling the related features:

1. `database/migrations/20261203_create_media_assets.sql`
2. `database/migrations/20261204_expand_media_asset_categories.sql`
3. `database/migrations/20261203_create_circle_hub_market.sql` (creates `BLIN9_products`)
4. `database/migrations/20261204_create_product_media.sql`
5. `database/migrations/20261203_create_feed_post_media.sql`
6. `database/migrations/20261203_add_company_logo_url.sql`
7. `database/migrations/20261203_create_user_connections.sql`
8. `database/migrations/20261203_create_notifications.sql`

The category expansion allows the `ad` media category already accepted by the upload API. Run each migration once and record the applied filename and timestamp in your deployment checklist. Do not run production migrations until a backup and a clean test-database migration check are complete.

## Upload flow

1. Authenticated client calls `POST /api/media/upload` with JSON: `fileName`, `mimeType`, `sizeBytes`, and `category`.
2. API returns a short-lived signed PUT URL (5 minutes). The browser uploads directly to R2 using the returned `Content-Type` header. Media bytes do not pass through the Vercel function.
3. Client calls `POST /api/media/complete` with `mediaId`, `objectKey`, `fileName`, `mimeType`, `sizeBytes`, and `category`.
4. API checks the object in R2 and writes its metadata to Neon.

Allowed images: JPEG, PNG, WebP, GIF (up to 10 MB).
Allowed videos: MP4, WebM (up to 100 MB). Video duration must also be checked by the client before requesting an upload; the upload API currently validates MIME type and size, not duration.

## BLIN9 Feed attachments

The Feed composer supports up to five images/videos per post. It requests signed uploads, sends each file directly to R2, confirms the object with the completion API, and sends the resulting media IDs to `POST /api/feed`.

Feed attachments are linked through `feed_post_media`. Run the Feed attachment migration after the media assets and category migrations:

1. `20261203_create_media_assets.sql`
2. `20261204_expand_media_asset_categories.sql`
3. `20261203_create_feed_post_media.sql`

The browser checks video duration metadata and blocks clips longer than 30 seconds. The API enforces MIME type and size; it does not independently decode video duration, so server-side media scanning/transcoding remains a follow-up hardening task.

## Company logos

Company owners and admins can upload a JPG, PNG, or WebP logo (up to 10 MB) from the Company Profile editor. The logo is uploaded to R2 under the `company` category, verified by the completion API, and saved to `companies.logo_url` when the profile is saved.

Run `database/migrations/20261203_add_company_logo_url.sql` before using the company logo editor.


## BLIN9 Market product galleries

Product listing supports up to five images per product. Each image is uploaded through the authenticated `product` media category, verified by `POST /api/media/complete`, then attached to the product through `BLIN9_product_media`. The Market API only attaches media records owned by the current user and marked with category `product`. Public product and company-owned listing responses return ordered image URLs for display.

Apply these migrations before enabling product image galleries:

1. `20261203_create_media_assets.sql`
2. `20261204_expand_media_asset_categories.sql`
3. `20261203_create_circle_hub_market.sql`
4. `20261204_create_product_media.sql`

The product media relation cascades when a product is deleted and prevents deleting an asset while it is still attached. Add a controlled media cleanup workflow before enabling user-facing deletion of product images.
