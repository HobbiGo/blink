# BLINK external service setup

This guide applies to the Preview deployment for `feature/finalize-blin9-modules`.
Do not copy Preview credentials into Production until the module acceptance checks pass.

## 1. Finance invoice approval migration

Migration file: `database/migrations/20261205_finance_buyer_invoice_approval.sql`.

It has been applied to the isolated Neon branch `preview/pr-4-feature/finalize-blin9-modules` in project `blink-production` and the two approval columns were confirmed in `information_schema`.

The Production Neon branch has not been changed. Apply the same migration to Production only as part of the approved release/merge process.

## 2. Manual bank transfer (selected Preview payment method)

Preview uses manual bank transfer, not an online payment gateway. Buyers submit invoice transfer references from `/finance/manual-payments`; campaign owners submit Ads campaign references from the same page. An explicitly authorized BLINK Finance reviewer checks the receiving bank statement and verifies or rejects each submission. Only successful reviewer verification marks the invoice or campaign paid and posts the corresponding ledger entries. An Ads campaign still needs separate Ads reviewer approval before it can run. A payer-submitted reference alone never marks an invoice or campaign paid.

Migration `database/migrations/20261205_ads_manual_payment_review.sql` has been applied to the isolated Neon Preview branch to store manual Ads campaign payment submissions. Production has not been changed.

Required Preview environment variables (set only after confirming the receiving account and reviewer):

- `BLINK_PAYMENT_PROVIDER=manual`
- `BLINK_MANUAL_BANK_NAME`: receiving bank name.
- `BLINK_MANUAL_BANK_ACCOUNT_NAME`: exact receiving account holder name.
- `BLINK_MANUAL_BANK_ACCOUNT_NUMBER`: receiving account number.
- `BLINK_MANUAL_BANK_CURRENCY`: e.g. `IDR`.
- `BLINK_FINANCE_REVIEWER_USER_IDS`: comma-separated numeric BLINK user IDs authorized to verify transfers.

Do not guess bank details or reviewer IDs. Keep the reviewer list minimal. The receiving account must be controlled by the business owner/authorized adult, and payment credentials should never be shared in chat.

The signed webhook below remains available for a future gateway integration, but it is not used for manual bank transfers:

The application currently exposes a provider-neutral signed webhook:

- Endpoint: `POST /api/webhooks/payments`
- Signature header: `x-blink-payment-signature`
- Signature: lowercase/uppercase hex HMAC-SHA256 of the exact raw request body, using `BLINK_PAYMENT_WEBHOOK_SECRET`.
- Provider label: `BLINK_PAYMENT_PROVIDER` (optional; defaults to `configured_gateway`).

Required Preview environment variables:

- `BLINK_PAYMENT_PROVIDER`: provider identifier, e.g. the chosen gateway's short name.
- `BLINK_PAYMENT_WEBHOOK_SECRET`: long random webhook signing secret shared with the gateway/adapter.

Normalized successful payment payload:

```json
{
  "eventId": "unique-provider-event-id",
  "status": "paid",
  "amount": "125000.00",
  "currency": "IDR",
  "invoiceId": "invoice-uuid"
}
```

For Ads campaign billing, send `campaignId` instead of `invoiceId`. Exactly one of those IDs is required. Amount and currency must match the stored invoice/campaign exactly. Invoice payments are accepted only after buyer approval. Duplicate provider event IDs are idempotently ignored.

A gateway-specific adapter is still required if the chosen provider signs events differently or sends a different event schema. Do not mark an order paid from a browser redirect or client-side callback.

## 3. Carrier tracking and Finance-linked shipment costs

Migrations `database/migrations/20261205_carrier_webhook_events.sql`, `database/migrations/20261205_logistics_finance_charges.sql`, and `database/migrations/20261205_logistics_finance_charge_counterparty.sql` have been applied to the isolated Neon Preview branch. They provide idempotent carrier webhook receipts and provider-neutral shipment cost records visible to both companies in Finance. Production has not been changed.

The Logistics module supports manual shipment creation and tracking updates now. It also records shipping, insurance, customs, handling, and other charges with payer, counterparty, payee, amount, currency, source, and payment status. Finance exposes these records at `/finance` → `Logistics costs` through `GET /api/finance?view=logistics-costs`. Recording a cost does not mark it paid or post ledger entries; a verified Finance settlement flow must do that separately.

A carrier/aggregator provider has not yet been selected, so no provider-specific adapter or webhook credentials are active. Later, Indonesian and global providers will be connected through adapters that map provider-specific API/webhook fields into BLIN9's normalized event contract. The core Logistics workflow and database must remain provider-neutral.

See `docs/modules/LOGISTICS_FINANCE_INTEGRATION.md` for the end-to-end workflow, normalized event schema, adapter boundary, Finance reconciliation contract, and future API checklist.

- Endpoint: `POST /api/webhooks/carriers`
- Signature header: `x-blink-carrier-signature`
- Signature: hex HMAC-SHA256 of the exact raw request body using `BLINK_CARRIER_WEBHOOK_SECRET`.

Required Preview environment variable:

- `BLINK_CARRIER_WEBHOOK_SECRET`: long random secret shared with the carrier/aggregator webhook configuration.

Normalized event example:

```json
{
  "carrier": "carrier-code",
  "eventId": "unique-carrier-event-id",
  "trackingNumber": "tracking-number",
  "status": "in_transit",
  "note": "Shipment is moving through the network",
  "location": "Distribution hub"
}
```

Supported statuses: `in_transit`, `exception`, `returned`, `delivered`. Events must use the exact carrier name and tracking number stored on the shipment. A carrier-specific adapter may be needed for provider-specific signatures, status names, and payload formats.

## 4. Ads reviewer access

The reviewer page and API are implemented, but reviewer access remains intentionally closed until the owner identifies the authorized BLINK reviewer account(s). No reviewer IDs are configured yet.

Required Preview environment variable:

- `BLINK_ADS_REVIEWER_USER_IDS`: comma-separated numeric BLINK user IDs allowed to access `/ads/review`.

Example format only: `123,456`. Replace with explicitly authorized reviewer user IDs. Do not use email addresses, company IDs, or arbitrary values. Keep the reviewer list minimal.

## 5. Meet TURN relay

The ICE endpoint already supports short-lived coturn REST credentials and STUN fallback. A live TURN provider/server has not yet been selected, so TURN is not active; do not treat STUN fallback as a production-ready relay configuration.

Required Preview environment variables for coturn REST authentication:

- `BLINK_TURN_URLS`: comma-separated TURN/TURNS URLs, e.g. `turn:turn.example.net:3478?transport=udp,turns:turn.example.net:5349?transport=tcp`.
- `BLINK_TURN_SHARED_SECRET`: coturn `static-auth-secret` value. Keep this server-side only.

The Meet ICE endpoint issues short-lived, participant-scoped credentials (one-hour expiry). The browser receives the temporary username/credential, not the shared secret. STUN remains as fallback when TURN is not configured.

## 6. Vercel Preview configuration checklist

Set the variables above only for the Preview target and branch `feature/finalize-blin9-modules` until acceptance is complete. Redeploy the Preview after changing environment variables.

Never commit real secrets to GitHub, paste them into source files, or put server secrets in `NEXT_PUBLIC_*` variables. Use the gateway/carrier/TURN provider dashboards to create or rotate secrets. Production values should be configured separately after release approval.
