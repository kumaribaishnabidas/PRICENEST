# PRICENEST Notification Worker

The notification outbox is written in the same PostgreSQL transaction that
triggers a price alert. The standalone worker reads those records and forwards
a signed-by-bearer-token webhook request to a configured delivery service.

## Configuration

Set these environment variables in the worker runtime:

- `DATABASE_URL`: PostgreSQL connection string.
- `NOTIFICATION_WEBHOOK_URL`: HTTPS endpoint that accepts price-alert events.
  Plain HTTP is accepted only for localhost development.
- `NOTIFICATION_WEBHOOK_TOKEN`: high-entropy bearer token shared with the
  receiving webhook service.

Never commit real credentials. The webhook receiver should validate the bearer
token, use the `Idempotency-Key` header to deduplicate deliveries, and own
email or push-provider credentials.

## Run

From the backend directory:

```bash
npm install
npx prisma generate
npx prisma migrate deploy
npm run build
npm run start:worker
```

Run the API separately with `npm run start:prod` or the deployment's API
start command. The worker is a separate process and can be scaled independently.

## Delivery behaviour

- Claims batches of up to 20 records using PostgreSQL row locks and
  `SKIP LOCKED`, allowing multiple worker instances.
- Uses a ten-minute processing lease to recover work abandoned by a crashed
  worker.
- Sends `price_alert.triggered` with user contact details and alert target
  information to the configured webhook.
- Sends the notification ID as the idempotency key. The receiver must honour
  this key because a worker can retry after a timeout even if the receiver
  already accepted the previous request.
- Retries failures up to five attempts with exponential backoff, capped at one
  hour. After the final failure, the record remains `FAILED` for inspection.
- Marks successful deliveries `SENT` and records `sentAt`.

The worker does not directly integrate with a specific email or push provider.
A production webhook receiver must be deployed, secured, monitored, and tested
before notifications can reach customers.
