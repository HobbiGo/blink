# BLINK Master Blueprint — Delivery Tracker

**Source of truth:** BLINK Master Blueprint v1.0 (1 December 2026)  
**Repository:** `HobbiGo/blink`  
**Working branch:** `feature/r2-media-upload`  
**Architecture:** Next.js modular monolith + Neon PostgreSQL + Cloudflare R2.

This tracker records implementation evidence and outstanding acceptance gates. It does not replace the approved Master Blueprint.

## Locked product and engineering rules

- BLINK is a separate product from VOIN and VOINNECT.
- One user identity can operate a personal profile and multiple company identities.
- The ten first-class modules remain Feed, Market, Connect, Circle, Hub, Chat, Meet, Ads, Logistics and Finance.
- Keep the current Next.js, TypeScript, NextAuth and Neon PostgreSQL architecture. Do not replace the stack without an explicit architecture decision.
- Cloudflare R2 stores media bytes; Neon stores media metadata, ownership and relationships.
- Meet's initial participant limit is 10.
- Feed posts publish immediately after the user's content reminder; do not add mandatory AI pre-publication approval.
- Feed supports text, images and short video (target 5–15 seconds, maximum 30 seconds). Live is a separate capability.
- Product listing lifetime is independent of paid advertising or product-promotion duration. Expired listings become inactive/expired and are not deleted; suppliers can renew them.
- Advertising and product-promotion durations use 1, 3, 7, 14, 30 or 90 days, with scheduled start and end timestamps.
- Finance ledger records must be append-only; corrections use reversals/adjustments and idempotency keys.
- Payment, payout, refund, booking and shipment outcomes must come from verified, appropriately licensed providers. Never simulate a successful external transaction.
- Original user content is retained when translations are generated; translations never overwrite source content.
- Enforce authorization on the server and in database constraints, not only in the UI. Never commit secrets.

## Current implementation status

| Area | Verified implementation evidence | Status / remaining work |
|---|---|---|
| Homepage and dashboard | Responsive homepage/dashboard and module navigation exist | Partial: dashboard destinations still do not expose all ten first-class modules; final information architecture and mobile review remain |
| Authentication | NextAuth Credentials and GitHub provider, login/register and session-aware dashboard | Partial: verify email recovery, verification, OAuth callbacks, rate limits and session lifecycle |
| Personal profile | Personal account/profile route and profile schema exist | Partial: inspect field completeness, privacy and edit/save journeys |
| Company identity | Company profiles, active account switching, memberships and invitations | Partial: verify every role and invitation state end-to-end |
| Media / R2 | Authenticated upload and completion APIs, media metadata, Feed attachments and company logo upload foundation | Foundation: real R2 upload, CORS, public/private access and mobile file tests still required |
| Feed | Authenticated feed reads, immediate text/media publishing, public/company destinations, up to five R2 media attachments; likes, comments, shares, follow controls and post reports added to the working branch | Partial: latest engagement changes await CI; verify real R2 upload, video constraints, moderation reminders and Live |
| Connect | Directory, incoming/outgoing requests, accept/decline, cancel, accepted-connection views; profile visibility now checks accepted connection state | Partial: block/report, introductions, privacy edge cases, notifications and cross-account testing remain |
| Notifications | Notification schema/API, center and initial Connect/company invitation hooks | Partial: verify all event hooks, unread/read state, deduplication and delivery |
| Circle | Public/private Circle creation, join requests, active-member posting, owner approval/block/remove and private-post access checks | Initial workflow implemented in branch; role moderation, files/events and full authorization tests remain |
| Hub | Workspace/project/task creation, member directory, username-based invitations, invitee accept/decline, notifications, task assignment and assignee/creator/admin status permissions, member removal and pending-invite cancellation | Partial: core collaboration workflow is implemented on the working branch; richer project lifecycle and full role tests remain |
| Market | Product catalog/listing, listing expiry/renewal, RFQ creation/closure, supplier quotation, buyer accept/reject and supplier withdrawal APIs/UI | In progress: latest Market changes are on the working branch; CI production build and deployed smoke tests are pending. Product variants, tiered pricing, samples, purchase orders, disputes and media remain |
| Meet | Room lifecycle, authenticated signaling, participant presence, host controls and browser WebRTC UI | Partial: cross-network reliability, TURN/SFU, reconnect, mobile/browser tests and hard 10-person enforcement need verification |
| Chat | Direct, group and company conversations; messages, edit/remove, reactions, reports, block/unblock, unread counts and notifications; active company membership enforced; polling refresh | Initial text messaging workflow implemented on the working branch and CI-passing; attachments, group administration, push-based realtime, read receipts polish and full cross-account tests remain |
| Ads | Campaign drafts and product promotions, R2 image/video creatives, fixed 1/3/7/14/30/90-day durations, scheduled start/end, separate listing expiry, review/billing lifecycle fields | Draft manager implemented on the working branch and CI-passing; review tooling, verified payments, ad serving, metrics and delivery integration remain. Drafts are not delivered or marked paid |
| Logistics | No carrier adapter or verified shipping lifecycle | Not implemented |
| Finance | No auditable ledger/payment-provider lifecycle verified | Not implemented |
| AI Assistant | Authenticated BLINK AI API through Neon AI Gateway, GPT model catalog check, per-user daily request limit and token accounting | Preview-only environment variables and scoped credential configured; actual GPT inference still awaits a new Preview deployment and live model/credit check |\n| Translation | No shared translation service verified | Not implemented |
| Global search | No permission-aware cross-module search verified | Not implemented |
| Audit, analytics and workflows | Not yet verified across modules | Needs architecture and implementation |

## Delivery sequence and acceptance gates

### Workstream A — Foundation and identity
1. Verify registration, login, OAuth, password recovery, session lifecycle and account switching.
2. Verify personal profiles, multiple company profiles, memberships and invitation acceptance/decline.
3. Write and test a server-side role/permission matrix for owner, admin, employee, buyer, supplier and personal accounts.
4. Verify R2 upload, completion, ownership, visibility, file limits and CDN access.
5. Verify notification creation, read state, deduplication and links from every module.
6. Complete mobile and desktop smoke tests.

**Exit gate:** clean database migration rehearsal, role-based API tests, auth tests and real R2 upload/read pass.

### Workstream B — Community and collaboration
1. Circle: public/private communities, join requests, roles, discussions, files and events.
2. Hub: workspaces, members, projects, tasks, assignments, timelines, documents and activity history.
3. Chat: direct/group/company conversations, participants, messages, attachments, read receipts, reactions, block/report and realtime delivery.
4. Permission-aware search across profiles, companies, Feed, products, Circle and Hub.
5. Meet: scheduled/instant rooms, invitations, waiting room, host controls, attendance, reconnect and TURN/SFU.

**Exit gate:** member/owner/admin permission matrix passes, private resources cannot leak, and core journeys work on mobile and desktop.

### Workstream C — Global commerce
1. Product catalog: categories, variants, media, MOQ, tiered pricing, stock, supplier profile and listing expiry/renewal.
2. Buyer/supplier dashboards and company verification state.
3. RFQs and items, quotations and items, sample requests, negotiation history and notifications.
4. Purchase orders, order items, status history, reviews and disputes.
5. Integrate order conversations with Chat and Meet.
6. Keep listing lifetime separate from promotion lifetime.

**Exit gate:** buyer/supplier authorization, RFQ-to-quotation state transitions, listing expiry/renewal and order audit trail pass integration tests.

### Workstream D — Growth and monetization
1. Ads campaigns and creatives, permitted targeting, schedules, budgets, review, billing and impressions/clicks/conversions.
2. Product promotions with fixed duration options (1, 3, 7, 14, 30, 90 days), scheduled start/end, and lifecycle states.
3. Subscriptions, entitlements, referral attribution, analytics, developer API keys and usage controls.
4. Display fees, taxes, commissions, terms and consent before any charge.

**Exit gate:** a campaign cannot be delivered or marked paid without approval and verified payment-provider evidence.

### Workstream E — Finance and Logistics
1. Finance: invoices, payment intents/provider events, payment status, append-only ledger, reversals, refunds, payouts, reconciliation and reports.
2. Logistics: shipping quotes, carrier adapters, bookings, pickup scheduling, tracking events, delivery confirmation and documents.
3. Connect Market order lifecycle to Finance and Logistics using documented domain events and idempotency keys.

**Exit gate:** external provider events are authenticated, idempotent and auditable; no simulated success states.

### Workstream F — Global scale
Multi-currency, localization, document translation, international payment/carrier adapters, mobile apps, enterprise features, scaling and disaster recovery.

## End-to-end acceptance journeys

1. **Identity:** register → verify/recover account → complete personal profile → create/join company → invite member → accept/decline → switch account → verify permissions.
2. **Community:** discover → Connect → join Circle → create Hub project → assign tasks → coordinate in Chat/Meet.
3. **Commerce:** discover product/supplier → RFQ → supplier quotation → buyer decision → purchase order → verified payment → shipment tracking → delivery → Finance reconciliation.
4. **Growth:** create campaign → review → schedule → verified delivery metrics → verified billing/report.
5. **Media:** upload from mobile/desktop → server verifies ownership → publish Feed post → authorized users can view media → unauthorized users cannot access private media.

## Engineering and release gates

- Every module must have documented schema, API contract, permission matrix, state transitions and tests.
- Migrations must be ordered and repeatable where possible; rehearse against a disposable database before Production.
- CI must pass dependency install, TypeScript, ESLint, tests and production build.
- CI success is not proof that OAuth, email, R2, WebRTC, payments or carrier integrations work.
- Verify Vercel environment variables, Neon connections, R2 bucket/CORS/domain, OAuth callbacks, email, realtime/video, payment and carrier adapters before enabling the relevant features.
- Keep secrets server-side and out of source control.
- Keep the implementation PR in Draft until CI and environment-backed smoke tests pass.
- Do not deploy repeatedly while the Vercel daily deployment quota is exhausted; batch reviewed changes and deploy once the limit resets.
- Do not merge to `main` or claim Production readiness until the release gates pass.

## Progress log

- Circle: server-side private membership and posting access checks added; Circle UI and owner membership controls added to the working branch.
- Market: API and UI expanded for products, RFQs, supplier quotations, buyer decisions, withdrawal, listing expiry and renewal.
- Market database queries were syntax-checked against Neon Preview using read-only EXPLAIN statements.
- Latest Market TypeScript and ESLint CI steps completed; production build was still running at last check.
- Latest successful Vercel Preview deployment predates the newest Market changes. Vercel's Free daily deployment limit has been reached, so the latest Market changes are not yet deployed.
