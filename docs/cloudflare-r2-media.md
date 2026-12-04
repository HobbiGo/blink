# Cloudflare R2 private media storage

## Storage model

- Cloudflare R2 stores the media bytes in a **private bucket**.
- Neon PostgreSQL stores media ownership, category, object key, MIME type, size and relationships.
- The browser receives a short-lived signed PUT URL for upload.
- The application verifies the uploaded object with R2 `HeadObject` before saving its metadata.
- Media reads go through the authenticated `GET /api/media/[mediaId]` route. That route checks the viewer's ownership or content visibility before issuing a five-minute signed GET URL.
- Do not expose the R2 S3 credentials to the browser or use a public bucket for private user media.

The current implementation uses the application URL `/api/media/{mediaId}` as the media reference. **`R2_PUBLIC_URL` is not required by the current private-media implementation.**

## Vercel environment variables

Configure the following variables server-side for each environment that should accept uploads:

- `R2_ACCOUNT_ID`: Cloudflare account ID.
- `R2_ACCESS_KEY_ID`: R2 S3 API access key ID.
- `R2_SECRET_ACCESS_KEY`: R2 S3 API secret access key.
- `R2_BUCKET_NAME`: private bucket name.
- `R2_ENDPOINT`: `https://<ACCOUNT_ID>.r2.cloudflarestorage.com`.
- `R2_REGION`: `auto`.

Never add R2 credentials to variables prefixed with `NEXT_PUBLIC_`.

Use a separate private bucket and separate R2 credentials for Preview testing. Do not point Preview at the Production bucket: test uploads and deletion flows must not change Production media. Keep the Preview environment variables scoped to the exact Preview Git branch.

## Bucket CORS

The browser uploads directly to R2 using a signed PUT URL. Configure the bucket CORS policy to allow only the exact origins that need to upload:

- the current Vercel Preview branch URL used for testing;
- the approved Production custom domain, once selected.

Allow the `PUT` method and the `Content-Type` request header. Expose `ETag` only if the client needs it. Do not use a wildcard origin for Production.

## Database migrations

Apply these migrations in order on a disposable or Preview Neon branch before enabling media and the dependent modules:

1. `20261203_create_media_assets.sql`
2. `20261204_expand_media_asset_categories.sql`
3. `20261203_add_company_logo_url.sql`
4. `20261203_create_user_connections.sql`
5. `20261203_create_notifications.sql`
6. `20261203_create_circle_hub_market.sql`
7. `20261203_create_hub_invitations.sql`
8. `20261203_create_market_orders_samples.sql`
9. `20261203_create_feed_post_media.sql`
10. `20261203_create_meet.sql`
11. `20261203_create_ai_usage_limits.sql`
12. `20261203_create_ads_campaigns.sql`
13. `20261203_create_logistics_shipments.sql`
14. `20261203_create_finance_invoices_ledger.sql`
15. `20261203_add_global_search_indexes.sql`
16. `20261204_create_product_media.sql`
17. `20261204_enforce_ledger_append_only.sql`

The category check permits `feed`, `product`, `company`, `avatar`, and `ad`. The Feed attachment migration detects and renames the legacy `feed_post_media` table when it has the old `object_path` column, preserving that legacy data before creating the media-assets relation.

Record every applied migration filename and timestamp in the release checklist. Rehearse the complete ordered migration set against a disposable branch before Production. Do not run Production migrations until a backup and clean rehearsal have passed.

## Upload flow

1. An authenticated client calls `POST /api/media/upload` with `fileName`, `mimeType`, `sizeBytes`, and `category`.
2. The API validates the session, category, MIME type and size, then returns a five-minute signed PUT URL.
3. The browser uploads directly to the private R2 bucket using the returned `Content-Type` header.
4. The client calls `POST /api/media/complete` with the media ID, object key, file name, MIME type, size and category.
5. The API checks the uploaded object with R2 `HeadObject`, then records the media metadata in Neon.
6. When media is displayed, the app calls `GET /api/media/{mediaId}`. The route authorizes the viewer against the owner and the linked Feed, Market, Company, Profile or Ads record before redirecting to a short-lived signed GET URL.

The media UUID is not an authorization token. A signed GET URL must only be issued after checking the viewer's access to the underlying content.

## File constraints

- Images: JPEG, PNG, WebP and GIF, maximum 10 MB.
- Videos: MP4 and WebM, maximum 100 MB.
- Feed supports up to five media attachments per post.
- Video duration target is 5–15 seconds; maximum 30 seconds.

The upload API currently enforces MIME type and byte size. Video duration is checked in the client before upload; server-side decoding/scanning/transcoding is still a hardening requirement before relying on duration as a strict safety or product limit.

## Feed attachments

Feed posts may be published immediately after the user sees the content reminder, in line with the approved BLIN9 Feed policy. Do not add mandatory AI pre-publication approval.

The Feed composer uploads media through the shared media API, then sends the resulting media IDs to `POST /api/feed`. Attachments are linked through `feed_post_media`. The media delivery route must check that the post is published and approved and that the viewer can access at least one destination:

- public destination;
- company destination where the viewer is an active member;
- Circle destination where the viewer is an active Circle member.

## Company logos and profile avatars

Company logos use the `company` category and are displayed only for active company records. Profile avatars use the `avatar` category and respect the profile's visibility setting: public, accepted connections, or owner-only.

## Market product galleries

Product listing images use the `product` category and are attached through `blink_product_media`. The Market API accepts only media owned by the current user and marked with the `product` category. Published, non-expired listings may be viewed by authenticated users; draft or inactive product media remains limited to the owner and active company members.

## Ads creatives

Ads creatives use the `ad` category. Campaign owners can view their own creatives. Other users may view a creative only while its campaign is approved, paid, active, and within its scheduled start/end window. A campaign draft is never delivered or treated as paid.

## Production security checklist

- [ ] Private R2 bucket; no public object access.
- [ ] Separate Preview bucket and credentials.
- [ ] Exact CORS origins for Preview and Production.
- [ ] Server-side upload session and ownership validation.
- [ ] R2 object size and MIME verification on completion.
- [ ] Viewer authorization before signed GET URL issuance.
- [ ] Short-lived signed GET URLs and private cache headers.
- [ ] Server-side video duration verification or documented restriction before launch.
- [ ] No Production R2 credentials in Preview or client-side variables.
