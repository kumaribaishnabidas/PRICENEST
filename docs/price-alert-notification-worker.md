# Price-alert notification worker

PRICENEST stores a durable notification record in the same database transaction that triggers a price alert. The worker in `backend/src/notification-worker.ts` delivers those records to a configured notification webhook.

## Run locally

1. Apply all Prisma migrations to the local PostgreSQL database.
2. Set `DATABASE_URL` in the environment.
3. Set `NOTIFICATION_WEBHOOK_URL` to the HTTPS endpoint that accepts price-alert events.
4. Set `NOTIFICATION_WEBHOOK_TOKEN` to a high-entropy bearer token shared with that endpoint.
5. From `backend/`, run `npm run start:worker`.

Plain HTTP is accepted only for localhost development. The worker exits at startup if either webhook setting is missing or the URL is not permitted.

## Webhook contract

The worker sends a JSON POST with this shape:

```json
{
  "event": "price_alert.triggered",
  "notificationId": "outbox-record-id",
  "user": {
    "id": "user-id",
    "email": "customer@example.test",
    "fullName": "Customer Name"
  },
  "alert": {
    "id": "price-alert-id",
    "targetAmount": "499.00",
    "currency": "INR"
  }
}
```

Headers include `Authorization: Bearer <token>`, `Content-Type: application/json`, and `Idempotency-Key: <notificationId>`. The receiving service must authenticate the bearer token and deduplicate by idempotency key. It should return a 2xx response only after it has accepted responsibility for the event.

The payload contains personal data (email and name). Send it only to a service approved to process that data, protect its logs, and avoid retaining it longer than necessary. Do not put webhook tokens in source control.

## Delivery and recovery

- Claims are made in PostgreSQL transactions using `FOR UPDATE SKIP LOCKED`, allowing multiple worker processes to share the queue.
- Each claim increments the attempt count and sets a ten-minute lease.
- Failed deliveries are retried with exponential backoff, capped at one hour, for up to five attempts.
- Expired leases are reclaimed; records that exhaust their attempts become `FAILED`.
- A successful webhook response marks the record `SENT`.

Delivery is **at least once**, not exactly once. A worker can lose its connection after the remote service accepts an event but before the local row is marked `SENT`. The idempotency key is therefore required at the receiving service.

The worker does not send email or push notifications directly. The configured webhook is an integration boundary; a separate, authorized notification service must implement the actual channel delivery.
