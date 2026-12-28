# Idempotent retailer price ingestion

Provider integrations submit observations through:

`POST /api/v1/integrations/price-observations/:listingId`

The route requires the configured `X-Price-Ingestion-Key`. Requests must use the listing's configured currency and a non-future `observedAt` timestamp.

## Provider event identity

Providers should include `externalObservationId` in the JSON body whenever they have a stable event, snapshot, or record identifier:

```json
{
  "amount": 459.00,
  "currency": "INR",
  "sourceLabel": "retailer-feed",
  "observedAt": "2026-12-28T10:00:00.000Z",
  "shippingAmount": 40.00,
  "externalObservationId": "retailer-event-2026-000184"
}
```

The identifier is scoped to the retailer listing. The database enforces uniqueness for the pair `(listingId, externalObservationId)`. Repeating the same provider event returns the existing observation with `duplicate: true` and does not evaluate or trigger price alerts a second time.

For a newly accepted event, the response includes `duplicate: false`, the stored observation, and alert/notification counts. The observation and matching alert transitions are committed in one transaction.

If a provider does not supply `externalObservationId`, the request remains append-only and retries can create another observation. Providers should therefore send a stable identifier and reuse it for every retry of the same source event.

## Operational notes

- The idempotency key is not a replacement for provider authentication; the ingestion credential remains required.
- Use a distinct provider event ID for each genuinely new observation.
- Do not generate a fresh random event ID for each retry.
- Database uniqueness protects concurrent retries from inserting duplicate records.
- Existing observations are not retroactively assigned provider identifiers.
