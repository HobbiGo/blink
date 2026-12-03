# BLINK Master Blueprint Implementation Plan

**Governing product document:** BLINK Master Blueprint v1.0 (1 December 2026)  
**Repository:** `HobbiGo/blink`  
**Implementation branch:** `feature/r2-media-upload`  
**Architecture:** modular monolith with explicit domain boundaries and shared platform services.

This plan translates the Master Blueprint into implementation work and acceptance criteria. The blueprint remains the source of truth; this file tracks engineering progress and does not replace it.

## Locked architecture and product rules

- BLINK is separate from VOIN and VOINNECT.
- One user identity can own a personal profile and multiple company identities.
- Keep ten first-class modules: Feed, Market, Connect, Circle, Hub, Chat, Meet, Ads, Logistics, Finance.
- Shared services: Identity/Auth, profiles, translation, notifications, permission-aware search, security, moderation, media, analytics, workflows, API gateway, audit, localization.
- Start as a modular monolith on the existing Next.js/React/TypeScript + PostgreSQL (Neon) stack. Keep domain services and database boundaries explicit. Do not replace the current authentication/database stack merely to match an example option in the blueprint.
- Cloudflare R2 stores media bytes; PostgreSQL stores ownership and metadata.
- Meet's initial target is at most 10 participants.
- Finance records must be auditable. Ledger entries are append-only; corrections use reversals/adjustments and idempotency keys.
- Payment and logistics integrations must use appropriately licensed providers/adapters. Never simulate a successful external payment, booking, shipment, payout, or refund.
- Original user content remains stored when translations are created. A translation is derived content and must not overwrite the source.
- Enforce authorization on the server and in database policies/constraints, not only in the UI.

## Current repository baseline (verified by code inspection)

| Area | Current evidence | Status |
|---|---|---|
| Homepage / ecosystem | Ten module cards exist; Feed is the only card with a verified destination in the homepage source | Partial |
| Authentication | NextAuth Credentials + GitHub provider; login/register routes exist | Partial; email verification/recovery and security hardening remain |
| Personal profile | Profile API and account page exist | Partial |
| Company identity | Company CRUD, members, active account switching, invitations exist | Partial |
| BLINK Feed | Published text/media posts and R2 attachment flow exist | Partial; engagement, discovery, moderation/reporting and feed ranking remain |
| Media | R2 presigned upload and completion APIs; media metadata migrations | Foundation added; live bucket/database validation pending |\n| Notifications | `notifications` schema, authenticated list/read API, notification center, Connect and company-invitation event hooks | Initial implementation added; migration and end-to-end delivery tests pending |
| Connect | `/connect`, `/api/connect`, and `user_connections` migration added on the implementation branch; discover, incoming/outgoing requests, accept/decline, cancel, accepted connections | Initial implementation added; migration and end-to-end authorization tests pending |
| Market | No dedicated Market route/API or product schema found in inspected app tree | Not implemented |
| Circle | No dedicated Circle route/API found | Not implemented |
| Hub | No dedicated Hub route/API found | Not implemented |
| Chat | No dedicated Chat route/API found | Not implemented |
| Meet | No dedicated Meet route/API found | Not implemented |
| Ads | No dedicated Ads route/API found | Not implemented |
| Logistics | No dedicated Logistics route/API found | Not implemented |
| Finance | No dedicated Finance route/API found | Not implemented |
| Shared translation | No translation service/route found in inspected app tree | Not implemented |
| Notifications | `notifications` schema, authenticated list/read API, notification center, Connect and company-invitation event hooks | Initial implementation added; migration and end-to-end delivery tests pending |
| Global search | No permission-aware global search found in inspected app tree | Not implemented |
| Audit / analytics / workflows | Not yet verified in the repository | Needs implementation and inspection |

A passing CI run proves TypeScript, ESLint, and a production compilation succeeded with CI placeholder environment values. It does **not** prove that production database migrations, R2 credentials/CORS, OAuth, email, realtime, video, payment, or carrier integrations work.

## Delivery phases and acceptance criteria

### Phase 1 — Foundation
1. Complete identity and authentication: registration, secure login, GitHub OAuth, email verification, password recovery, session controls.
2. Personal profiles and multiple company profiles; invitations and membership lifecycle.
3. Server-side role/permission matrix for owner, admin, employee, buyer, supplier, and personal users.
4. Shared media service: upload, completion, ownership, visibility/access grants, file validation, CDN URLs.
5. Notification center with in-app records, preferences, delivery status, and event hooks.
6. Global Translation foundation with provider adapter, language detection, original text preservation, user preferences, caching, and feedback.
7. Responsive Home/dashboard and Feed.
8. Connect: profiles/directory, follow, connection request, accept/decline, introductions, block/report.

**Phase 1 is complete only when** migrations apply cleanly to a clean test database, permission tests pass for each role, core journeys pass on mobile and desktop, and media/auth flows pass against configured test services.

### Phase 2 — Community and communication
- Circle: public/private communities, membership requests, role-based moderation, discussions, group posts/files, events.
- Hub: workspaces, workspace members, projects, tasks, timeline, documents, activity history and cross-company permissions.
- Chat: one-to-one/group/company conversations, participants, messages, attachments, read receipts, reactions, blocking/reporting, translation and realtime delivery.
- Search: permission-aware search over profiles, companies, posts, products, communities and workspaces.
- Meet: scheduled/instant meetings, invitations, host controls, waiting room, attendance, secure join links, WebRTC signaling/SFU and hard capacity limit of 10.

### Phase 3 — Global commerce
- Market product catalog, categories, variants, media, MOQ, tiered pricing, stock and supplier profiles.
- Buyer/supplier dashboards and verification workflow.
- RFQs and items, supplier quotations and items, sample requests, negotiation history.
- Purchase orders, order items, status history/events, reviews and disputes.
- Integrations into Chat and Meet; all actions enforce buyer/supplier/company permissions.

### Phase 4 — Business operations
- Finance: invoices, payment intents/provider events, payment status, append-only ledger, reversals, refunds, payouts, reconciliation and reports.
- Logistics: shipping quotes, carrier adapters, bookings, pickup scheduling, tracking events, delivery confirmation and documents.
- Connect Market order lifecycle to Finance and Logistics using documented domain events and idempotency keys.
- External provider calls must be verified by signed webhooks/API responses; no fake success states.

### Phase 5 — Growth and monetization
- Ads: campaigns, creatives, permitted targeting, schedules, budgets, review, billing and impressions/clicks/conversions.
- Subscriptions, entitlements, referral attribution, analytics, developer API keys/webhooks and usage controls.
- Clear display of fees, taxes, commissions, terms and consent before any charge.

### Phase 6 — Global scale
- Multi-currency and localization, advanced document translation, international carrier/payment adapters, mobile apps, enterprise features, scaling and disaster recovery.

## Cross-module business journeys (end-to-end tests)

1. **Collaboration:** discover in Feed/Explore → Connect → join Circle → create Hub workspace/project → coordinate in Chat/Meet.
2. **Commerce:** find supplier/product in Market → send inquiry/RFQ → Chat/Meet negotiation → quotation → purchase order → payment provider confirmation → Logistics booking/tracking → delivery → Finance reconciliation.
3. **Growth:** create Ads campaign → moderation/review → schedule → verified delivery metrics → billing/report.
4. **Identity:** register → verify email → complete personal profile → create/join company → invite member → accept/decline invitation → switch account → verify permissions across every module.

## Required engineering gates

- Every domain has documented schema, API contract, permission matrix, state transitions and tests.
- Every migration is ordered, repeatable where possible, and applied to a disposable test database before production.
- Add unit, API/integration, authorization, and browser journey tests.
- CI must run dependency install, TypeScript, ESLint, tests and production build.
- Configure and verify Vercel environment variables, Neon connection, R2 bucket/CORS/custom domain, OAuth callback URLs, email provider, realtime/video services, payment and carrier adapters before enabling those features.
- Keep secrets server-side. Never commit credentials.
- Do not merge the draft PR or claim production-ready status until CI and environment-backed smoke tests pass.
