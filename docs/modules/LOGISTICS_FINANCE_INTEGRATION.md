# BLIN9 Logistics and Finance integration contract

This is the provider-neutral contract for the Logistics module. The application must work in manual mode before any Indonesian or global carrier API is connected.

## 1. Core workflow

1. Market creates a purchase order between a buyer company and a supplier company.
2. Supplier moves the order into fulfillment.
3. Logistics creates exactly one shipment record for that purchase order.
4. Until a carrier adapter is configured, the supplier can enter the carrier label, tracking number, optional HTTPS tracking URL, and dispatch note manually.
5. Logistics stores tracking events in chronological order. Manual events are labelled `manual`; normalized carrier events are labelled `carrier_api`.
6. Buyer or supplier company Owner/Admin may add a shipment cost record: shipping, insurance, customs, handling, or other.
7. The cost record identifies the payer company, the counterparty company, payee/provider name, amount, ISO 4217 currency, optional external reference, source, and payment status.
8. Both trading companies can see the same shipment cost in Finance → Logistics costs.
9. Cost recording is not payment settlement. It does not mark an invoice paid and does not post a ledger transaction. Payment status must change only after a separate verified Finance workflow.
10. Buyer confirms receipt manually, or a verified carrier event can move shipment/order delivery status forward.

## 2. Provider adapter boundary

Keep provider-specific code isolated from core Logistics. The TypeScript adapter contract is defined in `src/lib/logistics/carrier-adapter.ts`. It defines rate quotes, shipment booking, tracking, cancellation, and webhook normalization. The registry is intentionally empty until providers are selected. A future adapter must translate a provider's API response/webhook into this normalized internal event:

```ts
type NormalizedCarrierEvent = {
  provider: string;
  eventId: string;
  trackingNumber: string;
  status: "in_transit" | "exception" | "returned" | "delivered";
  note?: string;
  location?: string;
  occurredAt?: string;
};
```

Provider adapter responsibilities:

- Authenticate outbound API requests using server-side credentials.
- Verify the provider's webhook signature before parsing/processing the event.
- Map provider-specific status codes into the four normalized statuses.
- Map the provider's stable event ID and tracking number.
- Never trust a browser-supplied carrier event as verified.
- Pass the normalized event to the existing signed webhook contract.
- Preserve the provider event ID so duplicate webhook delivery is idempotent.

Do not make the core database schema depend on Biteship, JNE, J&T, DHL, FedEx, UPS, or any one carrier. Provider-specific field mapping belongs only in the adapter.

## 3. Existing normalized webhook

- Endpoint: `POST /api/webhooks/carriers`
- Signature header: `x-blink-carrier-signature`
- Signature: HMAC-SHA256 hex of the exact raw request body using `BLINK_CARRIER_WEBHOOK_SECRET`.
- The `carrier` field must match the carrier label stored on the shipment.
- Duplicate `(provider, provider_event_id)` receipts are ignored.
- Unsupported or invalid state transitions are not applied.

Example normalized payload:

```json
{
  "carrier": "provider-or-carrier-code",
  "eventId": "stable-provider-event-id",
  "trackingNumber": "tracking-number",
  "status": "in_transit",
  "note": "Shipment accepted by carrier",
  "location": "Origin facility"
}
```

The adapter must translate the provider's original event into this shape only after authenticating it. A provider with a different signature algorithm requires a provider-specific verification layer before forwarding a normalized event to the internal processing service; do not weaken the shared webhook signature check.

## 4. Shipment cost and Finance contract

Table: `blink_shipment_charges`.

- `shipment_id`: shipment this cost belongs to.
- `payer_company_id`: company responsible for the cost.
- `counterparty_company_id`: the other company on the purchase order; enables both parties to view the cost.
- `payee_name`: actual carrier, customs authority, insurer, or service provider.
- `charge_type`: shipping, insurance, customs, handling, or other.
- `amount` and `currency`: positive amount and three-letter ISO currency code.
- `payment_status`: unpaid, pending verification, paid, or waived.
- `source`: manual or provider API.
- `external_reference`: optional provider invoice/charge reference.

The Logistics API records costs; Finance reads them through `GET /api/finance?view=logistics-costs`. This is a reconciliation view, not a settlement engine. A later Finance payment workflow must verify the payment first, then update payment status and post balanced ledger entries transactionally with an audit trail.

## 5. Future API integration checklist

When the business owner selects providers, add only the missing provider adapter/configuration:

- Indonesia domestic shipping API credentials and webhook registration.
- Global carrier/aggregator API credentials and webhook registration.
- Provider-specific rate quote, booking/label, cancellation, and tracking mapping as supported.
- Server-side environment variables scoped to the Preview branch first.
- Signed webhook test fixtures for accepted, duplicate, invalid-signature, unknown-tracking, and terminal-state events.
- End-to-end test: Market order → shipment → carrier event → delivery confirmation → Logistics cost → Finance reconciliation.

Never commit API keys or secrets to GitHub or expose them through `NEXT_PUBLIC_*` variables. Keep manual mode available as a fallback if an external provider is unavailable.
