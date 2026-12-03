import { db } from "@/lib/db";

export type NotificationInput = {
  recipientId: number;
  actorId?: number | null;
  eventType: string;
  title: string;
  body?: string | null;
  actionUrl?: string | null;
  entityType?: string | null;
  entityId?: string | null;
  payload?: Record<string, unknown>;
  idempotencyKey?: string | null;
};

export async function createNotification(input: NotificationInput) {
  if (!Number.isSafeInteger(input.recipientId) || input.recipientId <= 0) {
    throw new Error("Invalid notification recipient.");
  }
  const title = input.title.trim().slice(0, 180);
  const eventType = input.eventType.trim().slice(0, 80);
  if (!title || !eventType) throw new Error("Notification title and event type are required.");

  await db.query(
    "INSERT INTO notifications (recipient_id, actor_id, event_type, title, body, action_url, entity_type, entity_id, payload, idempotency_key) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9::jsonb, $10) ON CONFLICT (recipient_id, idempotency_key) DO NOTHING",
    [
      input.recipientId, input.actorId ?? null, eventType, title,
      input.body?.slice(0, 2000) ?? null, input.actionUrl?.slice(0, 500) ?? null,
      input.entityType?.slice(0, 80) ?? null, input.entityId?.slice(0, 160) ?? null,
      JSON.stringify(input.payload ?? {}), input.idempotencyKey ?? null,
    ]
  );
}
