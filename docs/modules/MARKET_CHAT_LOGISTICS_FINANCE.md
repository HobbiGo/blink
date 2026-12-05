# Market, Chat, Logistics & Finance Integration

## Purchase-order conversation
- Each Market purchase order can have one dedicated Chat conversation.
- Market order detail calls `POST /api/chat` with `action: "createOrderConversation"` and the purchase order ID.
- The API verifies the signed-in user's active company is a buyer or supplier on that order.
- The conversation is created idempotently using `blink_conversations.purchase_order_id`.
- The initiating user and active buyer/supplier company Owner/Admin members are added as participants.
- Chat remains membership-gated; users outside the order's two companies are not added.
- The Chat header links back to the Market order, Logistics, and Finance.

## Fulfillment and delivery
- Supplier confirms the purchase order in Market and starts fulfillment.
- Supplier records carrier/tracking details in Logistics. The current tracking source is manual and clearly identified as supplier-provided.
- Logistics updates the purchase order status and records shipment events.
- Buyer confirms delivery in Logistics; Market order status and order history are updated from the same workflow.

## Finance handoff
- Supplier Owner/Admin can create an invoice from an eligible Market purchase order in Finance.
- Buyer reviews/approves the invoice before submitting a manual transfer reference.
- A reviewer verifies or rejects the transfer; only verification marks the invoice paid.
- Shipment charges recorded in Logistics are visible in Finance under logistics costs, with payer/counterparty information.
- Shipment charges are not automatically marked paid and are not silently added to the product invoice.

## Current limitations
- No carrier API is selected or connected. Tracking is manual until Indonesia/global providers are selected.
- Bank account details and reviewer user IDs remain unconfigured until the final setup stage.
- This integration is implemented on the isolated Preview branch and still requires CI/build and end-to-end account testing before it can be called production-ready.
