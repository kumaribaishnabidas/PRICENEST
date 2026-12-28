# Idempotent retailer price ingestion

Provider integrations submit observations through:

`POST /api/v1/integrations/price-observations/:listingId`

The route requires the `X-Price-Ingestion-Key` header. Requests must use the listing's configured currency and a non-future `observedAt` timestamp.

## Retailer-scoped ingestion credentials

Each retailer must have a distinct high-entropy credential configured in the backend environment. The environment variable name is derived from the retailer ID:

`PRICE_INGESTION_API_KEY_<NORMALIZED_RETAILER_ID>`

Normalize the retailer ID by converting it to uppercase and replacing every character other than A-Z or 0-9 with an underscore. For example, retailer ID `retailer-abc123` uses `PRICE_INGESTION_API_KEY_RETAILER_ABC123`.

Generate a random credential with at least 32 bytes of entropy, deliver it to that retailer through a secure channel, and store it in the deployment secret manager. Do not commit credentials to source control or place them in client-side applications. A credential is accepted only for listings belonging to its retailer. Paused or disabled retailers cannot submit observations.

For a controlled migration from the former shared credential, set `PRICE_INGESTION_ALLOW_LEGACY_SHARED_KEY=true` and retain `PRICE_INGESTION_API_KEY` temporarily. The shared credential is disabled by default and should be removed after all providers receive retailer-scoped credentials. Do not enable this compatibility flag in a new deployment.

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

## Ingestion audit trail

Every accepted observation writes an `ACCEPTED` audit row in the same database transaction as the observation and alert evaluation. A retry that matches an existing provider event writes a `DUPLICATE` audit row and returns the existing observation without evaluating alerts again. Audit rows retain the retailer, listing, provider event identifier (when supplied), outcome, and timestamp. They do not store credential values, request headers, or submitted secrets. The records are append-only at the application level and indexed by retailer and listing for operational review. Authentication failures are rejected by the guard before the ingestion controller and are not recorded in this table.

## Operational notes

- Provider credentials are retailer-scoped, but they are environment-managed rather than issued through a public credential-management API.
- Rotate a retailer credential with an overlap window: set the new value in `PRICE_INGESTION_API_KEY_<NORMALIZED_RETAILER_ID>` and temporarily set the old value in `PRICE_INGESTION_API_KEY_<NORMALIZED_RETAILER_ID>_PREVIOUS`. Redeploy, update the provider to use the new value, then remove the `_PREVIOUS` secret and redeploy again. Both values are accepted only during the overlap window. Keep the overlap short and remove the old value promptly.
- Use a distinct provider event ID for each genuinely new observation.
- Do not generate a fresh random event ID for each retry.
- Database uniqueness protects concurrent retries from inserting duplicate records.
- Existing observations are not retroactively assigned provider identifiers.
