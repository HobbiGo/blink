import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { createNotification } from "@/lib/notifications";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function safeEqualHex(expected: string, supplied: string) {
  if (!/^[0-9a-f]{64}$/i.test(supplied)) return false;
  const a = Buffer.from(expected, "hex");
  const b = Buffer.from(supplied, "hex");
  return a.length === b.length && timingSafeEqual(a, b);
}

export async function POST(request: NextRequest) {
  const secret = process.env.BLINK_CARRIER_WEBHOOK_SECRET;
  if (!secret) return NextResponse.json({ error: "Carrier webhook is not configured." }, { status: 503 });
  const raw = await request.text();
  if (raw.length > 24000) return NextResponse.json({ error: "Webhook payload is too large." }, { status: 413 });
  const supplied = request.headers.get("x-blink-carrier-signature") || "";
  const expected = createHmac("sha256", secret).update(raw).digest("hex");
  if (!safeEqualHex(expected, supplied)) return NextResponse.json({ error: "Invalid carrier signature." }, { status: 401 });

  let body: any;
  try { body = JSON.parse(raw); } catch { return NextResponse.json({ error: "Invalid JSON payload." }, { status: 400 }); }
  if (!body || typeof body !== "object" || Array.isArray(body)) return NextResponse.json({ error: "Invalid payload." }, { status: 400 });

  const provider = typeof body.carrier === "string" ? body.carrier.trim().slice(0, 120) : "";
  const eventId = typeof body.eventId === "string" ? body.eventId.trim().slice(0, 180) : "";
  const trackingNumber = typeof body.trackingNumber === "string" ? body.trackingNumber.trim().slice(0, 160) : "";
  const status = typeof body.status === "string" ? body.status.trim() : "";
  const note = typeof body.note === "string" ? body.note.trim().slice(0, 1000) : "";
  const location = typeof body.location === "string" ? body.location.trim().slice(0, 180) : "";
  if (provider.length < 2 || !eventId || trackingNumber.length < 3 ||
      !["in_transit", "delivered", "exception", "returned"].includes(status)) {
    return NextResponse.json({ error: "Provide carrier, eventId, trackingNumber and a supported shipment status." }, { status: 400 });
  }

  const payloadHash = createHash("sha256").update(raw).digest("hex");
  const client = await db.connect();
  let notification: { companyIds: string[]; shipmentId: string; orderId: string; status: string } | null = null;
  try {
    await client.query("BEGIN");
    const found = await client.query(
      `SELECT s.*,o.id AS order_id,o.buyer_company_id,o.supplier_company_id,o.status AS order_status
       FROM blink_shipments s
       JOIN blink_purchase_orders o ON o.id=s.order_id
       WHERE LOWER(s.carrier)=LOWER($1) AND s.tracking_number=$2
       FOR UPDATE OF s,o`,
      [provider, trackingNumber],
    );
    const shipment = found.rows[0];
    if (!shipment) {
      await client.query("ROLLBACK");
      return NextResponse.json({ error: "Shipment not found for this carrier and tracking number." }, { status: 404 });
    }

    const received = await client.query(
      `INSERT INTO blink_carrier_events(provider,provider_event_id,shipment_id,payload_hash,signature_verified)
       VALUES($1,$2,$3,$4,TRUE) ON CONFLICT(provider,provider_event_id) DO NOTHING RETURNING id`,
      [provider, eventId, shipment.id, payloadHash],
    );
    if (!received.rows[0]) {
      await client.query("COMMIT");
      return NextResponse.json({ success: true, duplicate: true });
    }

    const allowedTransitions: Record<string, string[]> = {
      in_transit: ["in_transit", "exception", "returned", "delivered"],
      exception: ["in_transit", "exception", "returned", "delivered"],
      delivered: ["delivered"],
      returned: ["returned"],
    };
    if (!(allowedTransitions[shipment.status] || []).includes(status)) {
      await client.query(
        "UPDATE blink_carrier_events SET processing_status='ignored',processed_at=NOW() WHERE provider=$1 AND provider_event_id=$2",
        [provider, eventId],
      );
      await client.query("COMMIT");
      return NextResponse.json({ success: true, processed: false, reason: "Shipment is already in a terminal state." });
    }

    const updated = await client.query(
      `UPDATE blink_shipments
       SET status=$2,
           delivered_at=CASE WHEN $2='delivered' THEN COALESCE(delivered_at,NOW()) ELSE delivered_at END,
           updated_at=NOW()
       WHERE id=$1 RETURNING id,status`,
      [shipment.id, status],
    );
    await client.query(
      `INSERT INTO blink_shipment_events(shipment_id,status,note,location,source,reported_by)
       VALUES($1,$2,$3,$4,'carrier_api',NULL)`,
      [shipment.id, status, note || "Carrier webhook update.", location || null],
    );

    if (status === "delivered" && shipment.order_status === "shipped") {
      await client.query("UPDATE blink_purchase_orders SET status='delivered',updated_at=NOW() WHERE id=$1", [shipment.order_id]);
      await client.query(
        "INSERT INTO blink_order_status_history(order_id,changed_by,from_status,to_status,note) VALUES($1,NULL,'shipped','delivered','Delivery confirmed by signed carrier webhook.')",
        [shipment.order_id],
      );
    }
    await client.query(
      "UPDATE blink_carrier_events SET processing_status='processed',processed_at=NOW() WHERE provider=$1 AND provider_event_id=$2",
      [provider, eventId],
    );
    notification = {
      companyIds: [shipment.buyer_company_id, shipment.supplier_company_id],
      shipmentId: shipment.id,
      orderId: shipment.order_id,
      status: updated.rows[0].status,
    };
    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK").catch(() => undefined);
    console.error("POST /api/webhooks/carriers:", error);
    return NextResponse.json({ error: "Unable to process carrier event." }, { status: 500 });
  } finally {
    client.release();
  }

  if (notification) {
    try {
      const members = await db.query(
        "SELECT DISTINCT user_id FROM company_members WHERE company_id=ANY($1::uuid[]) AND membership_status='active' AND role IN ('owner','admin')",
        [notification.companyIds],
      );
      await Promise.all(members.rows.map(async (member: { user_id: number }) => {
        try {
          await createNotification({
            recipientId: Number(member.user_id), actorId: null,
            eventType: "logistics.carrier_update",
            title: "Carrier tracking update",
            body: "Carrier reported shipment " + notification!.status.replaceAll("_", " ") + ".",
            actionUrl: "/logistics",
            entityType: "shipment", entityId: notification!.shipmentId,
            idempotencyKey: "carrier:" + provider + ":" + eventId + ":" + member.user_id,
          });
        } catch (error) { console.error("Carrier notification:", error); }
      }));
    } catch (error) { console.error("Carrier notification lookup:", error); }
  }
  return NextResponse.json({ success: true, processed: true });
}
