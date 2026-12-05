# BLINK — Ten-module implementation map

This document is the shared implementation map for the ten BLINK workspaces. It records the current route and service boundaries so future work extends the same ecosystem instead of creating parallel, disconnected features.

## Shared platform foundation

- Authentication and session: `src/lib/auth.ts`, `src/lib/auth.config.ts`, and `src/middleware.ts`.
- Database access: `src/lib/db.ts` (PostgreSQL through the shared pool).
- Shared media: `src/app/api/media/*` and the `media_assets` table.
- Notifications: `src/lib/notifications.ts` and `src/app/api/notifications/route.ts`.
- Account and company context: `src/app/api/account/switch/route.ts`, `src/app/api/companies/*`, and profile endpoints.
- Workspace entry points: `src/app/page.tsx` and `src/app/dashboard/page.tsx`.

Every module uses the same authenticated user identity. Company-owned actions must validate the caller's active company membership and role on the server; client-supplied company IDs are never authority by themselves.

## Module map

| # | Module | Workspace page | Primary API | Main data area |
|---:|---|---|---|---|
| 01 | Feed | `/feed` | `/api/feed`, `/api/feed/engagement` | Feed posts, destinations, media, reactions and comments |
| 02 | Market | `/market` | `/api/market`, `/api/market/orders`, `/api/market/samples` | Products, RFQs, quotations, purchase orders and samples |
| 03 | Connect | `/connect` | `/api/connect` | Professional connection requests and relationships |
| 04 | Circle | `/circle` | `/api/circle` | Public/private circles, memberships and posts |
| 05 | Hub | `/hub` | `/api/hub` | Workspaces, invitations, projects, members and tasks |
| 06 | Chat | `/chat` | `/api/chat` | Conversations, members, messages, reactions and safety reports |
| 07 | Meet | `/meet` | `/api/meet`, `/api/meet/ice` | Meeting rooms, participants, WebRTC signaling and TURN credentials |
| 08 | Ads | `/ads`, `/ads/review` | `/api/ads`, `/api/ads/review` | Campaign drafts, restricted review queue, creative media and provider-verified billing |
| 09 | Logistics | `/logistics` | `/api/logistics`, `/api/webhooks/carriers` | Shipments, manual events and signed carrier events |
| 10 | Finance | `/finance` | `/api/finance`, `/api/webhooks/payments` | Purchase-order invoices, buyer disputes, payment events and balanced ledger postings |

## Cross-module business flow

1. A company publishes a product or responds to a buyer request in **Market**.
2. Buyer and supplier actions create a purchase order and status history in **Market**.
3. An eligible purchase order can be converted into an invoice in **Finance**. The supplier issues the draft, the buyer explicitly approves or disputes it, and only a signed provider payment event can mark it paid and post balanced ledger entries.
4. A shipment can be recorded against an eligible purchase order in **Logistics**. Manually entered tracking is explicitly identified as manual, not carrier-verified.
5. **Ads** can promote a Market product using shared media assets. The Feed serves only campaigns that are active, approved, paid, within their schedule, and configured for Feed placement; drafts and unpaid campaigns are never displayed.
6. **Connect**, **Circle**, **Hub**, and **Chat** use the same user/company identity and shared notification service to support discovery, communities, collaboration and communication. Feed reactions/comments, Circle membership/discussions, and Hub task assignments/updates also generate notifications.
7. **Meet** uses authenticated meeting membership and server-mediated signaling; hosts are notified when participants join. Media connectivity uses server-issued short-lived TURN credentials when the coturn REST settings are configured, with STUN as a best-effort fallback.

## Database migration inventory

Apply the SQL files in `database/migrations/` only after the repository's pre-existing identity, personal-profile, company, and feed schema is present. Use this dependency-aware order (not plain alphabetical order):

- `20261203_add_company_logo_url.sql`
- `20261203_create_circle_hub_market.sql` (creates Circle, Hub and core Market tables)
- `20261203_create_market_orders_samples.sql`
- `20261203_create_media_assets.sql`
- `20261203_create_feed_post_media.sql`
- `20261203_create_user_connections.sql`
- `20261203_create_chat.sql`
- `20261203_create_hub_invitations.sql`
- `20261203_create_meet.sql`
- `20261203_create_ads_campaigns.sql` (depends on products and media assets)
- `20261203_create_logistics_shipments.sql`
- `20261203_create_finance_invoices_ledger.sql`
- `20261203_create_notifications.sql`
- `20261203_create_ai_usage_limits.sql`
- `20261203_add_global_search_indexes.sql` (depends on the indexed module tables)
- `20261204_add_feed_engagement_account_context.sql`
- `20261204_expand_media_asset_categories.sql`
- `20261204_create_product_media.sql` (depends on expanded media categories and products)
- `20261204_enforce_ledger_append_only.sql` (depends on Finance ledger tables)
- `20261205_ads_review_billing.sql` (depends on Ads campaign table)
- `20261205_carrier_webhook_events.sql` (depends on Logistics shipment table)
- `20261205_finance_ads_ledger.sql` (depends on Finance ledger tables and adds Ads expense posting)
- `20261205_finance_buyer_invoice_approval.sql` (adds buyer approval audit fields to Finance invoices)

Migrations are intended to be safe to re-run where they use `IF NOT EXISTS`; review any `ALTER TABLE` constraints against the target database before applying. Do not apply schema changes to production merely to make a preview check green.

## External-service setup

See [`EXTERNAL_SERVICES_SETUP.md`](./EXTERNAL_SERVICES_SETUP.md) for the exact Preview environment variables, signed webhook payload contracts, Ads reviewer access, coturn TURN configuration, and migration status. The Finance buyer-approval migration is applied only to the isolated PR #4 Neon Preview branch; Production remains unchanged.

## External-service boundaries

The application code must not pretend that an external service is connected when credentials or provider callbacks are absent:

- Video media connectivity needs a reachable TURN service for reliable calls across restrictive networks. The Meet ICE endpoint issues participant-scoped, one-hour coturn REST credentials when `BLINK_TURN_URLS` (comma-separated `turn:`/`turns:` URLs) and `BLINK_TURN_SHARED_SECRET` are configured; STUN remains the fallback when TURN is absent.
- Ads review is handled through `/ads/review` and `/api/ads/review`; only user IDs listed in `BLINK_ADS_REVIEWER_USER_IDS` (comma-separated numeric IDs) can approve/reject campaigns. Review decisions are audited. Payment uses the signed `/api/webhooks/payments` adapter and never marks a campaign paid from the client.
- Carrier updates can be delivered to `/api/webhooks/carriers` with an HMAC-SHA256 hex signature in `x-blink-carrier-signature`, computed over the exact raw JSON body using `BLINK_CARRIER_WEBHOOK_SECRET`. Payload: `{ carrier, eventId, trackingNumber, status, note?, location? }`. Supported statuses: `in_transit`, `delivered`, `exception`, `returned`. Provider event IDs are idempotent.
- Payment updates can be delivered to `/api/webhooks/payments` with an HMAC-SHA256 hex signature in `x-blink-payment-signature`, computed over the exact raw JSON body using `BLINK_PAYMENT_WEBHOOK_SECRET`; optional provider label: `BLINK_PAYMENT_PROVIDER`. Payload must include `{ eventId, status: "paid", amount: "decimal-string", currency }` and exactly one of `invoiceId` or `campaignId`. The amount and currency must exactly match the invoice total or campaign budget. Duplicate events are ignored; invoice payment posts balanced buyer/supplier ledger entries. A user-facing action must never mark an invoice or campaign paid by itself.
- Required environment configuration: `BLINK_PAYMENT_WEBHOOK_SECRET`, optional `BLINK_PAYMENT_PROVIDER`, `BLINK_CARRIER_WEBHOOK_SECRET`, `BLINK_ADS_REVIEWER_USER_IDS` (comma-separated user IDs), plus the Meet TURN variables above.
- These webhook routes are provider adapters, not payment or carrier accounts: the selected external provider must be configured to sign and send the documented payloads. The payment adapter expects decimal amounts as strings to avoid floating-point rounding.
- Object uploads require the configured object-storage credentials and bucket.

These are explicit integration gates, not reasons to replace working database-backed workflows with demo data.

## Completion discipline

Keep all ten modules on the same feature branch until implementation work is complete. Before merging to `main`, run the repository CI checks, apply pending migrations to the intended environment, exercise each module while authenticated, verify cross-module purchase-order → invoice → shipment flow, and confirm that required external services are configured. Do not describe a module as production-ready solely because its page returns HTTP 200.
