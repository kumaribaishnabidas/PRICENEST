# Customer Wishlist and Price Alert API

All endpoints below require a valid access token:

`Authorization: Bearer <access-token>`

The API scopes every wishlist and alert query to the authenticated user. A caller cannot read or mutate another user's wishlist by supplying its identifier.

## Wishlists

### Create a wishlist

`POST /api/v1/products/me/wishlists`

```json
{ "name": "Home office setup" }
```

### List the current user's wishlists

`GET /api/v1/products/me/wishlists`

Returns each owned wishlist and its items.

### Add a product variant

`POST /api/v1/products/me/wishlists/:wishlistId/items`

```json
{ "variantId": "variant_id" }
```

Only active product variants can be added. Re-adding the same variant returns `409 Conflict`.

### Remove a wishlist item

`DELETE /api/v1/products/me/wishlists/:wishlistId/items/:itemId`

The item must belong to the specified wishlist, and the wishlist must belong to the authenticated user.

## Price alerts

### Create an alert

`POST /api/v1/products/me/price-alerts`

```json
{
  "productVariantId": "variant_id",
  "targetAmount": 499.99,
  "currency": "INR"
}
```

The target must be a positive amount with at most two decimal places. Currency must be a three-letter uppercase code. The referenced variant must belong to an active product.

### List the current user's alerts

`GET /api/v1/products/me/price-alerts`

### Pause an active alert

`PATCH /api/v1/products/me/price-alerts/:alertId/pause`

Moves an owned `ACTIVE` alert to `PAUSED`. A paused alert is not evaluated
against incoming observations.

### Resume a paused alert

`PATCH /api/v1/products/me/price-alerts/:alertId/resume`

Moves an owned `PAUSED` alert back to `ACTIVE`.

### Archive an alert

`PATCH /api/v1/products/me/price-alerts/:alertId/archive`

Moves an owned `ACTIVE`, `PAUSED`, or `TRIGGERED` alert to `ARCHIVED`.
Archived alerts cannot be resumed through the current API.

### List notification delivery records

`GET /api/v1/products/me/notifications`

Returns the latest 50 notification outbox records owned by the authenticated
user, including delivery status and retry metadata. This endpoint reports
delivery state; it does not itself send notifications.

## Alert evaluation

When a provider submits a new price observation through
`POST /api/v1/integrations/price-observations/:listingId`, PRICENEST evaluates
active alerts for that exact product variant and currency in the same database
transaction as the observation insert.

An alert is marked `TRIGGERED` when the observed amount is less than or equal
to its target amount. The ingestion response includes `alertsTriggered`, the
number of alerts transitioned by that observation.

For each matching alert, the same transaction also creates a durable
`AlertNotification` outbox record with `PENDING` status. The ingestion
response reports both `alertsTriggered` and `notificationsQueued`.

The outbox currently records delivery state and retry metadata, but no worker
or external email/push delivery provider is connected yet. A separate worker
can claim pending records, update attempts and delivery status, and retry
failures without losing the notification intent if the API process stops.

## Error responses

- `400`: invalid request fields.
- `401`: missing or invalid access token.
- `404`: referenced wishlist, item, or active variant was not found.
- `409`: duplicate wishlist item.


## FastAPI route parity

The incremental FastAPI service exposes the price-alert and notification operations at the same versioned paths as the NestJS API:

- `GET /api/v1/products/me/price-alerts`
- `POST /api/v1/products/me/price-alerts`
- `PATCH /api/v1/products/me/price-alerts/:alertId/pause`
- `PATCH /api/v1/products/me/price-alerts/:alertId/resume`
- `PATCH /api/v1/products/me/price-alerts/:alertId/archive`
- `GET /api/v1/products/me/notifications`

These routes require an access-token bearer credential and enforce user ownership in the database query. Invalid state transitions and identifiers outside the caller's ownership return `404`, matching the NestJS controller behavior. The FastAPI route implementation is covered by PostgreSQL integration tests for creation, validation, state transitions, and notification isolation.

FastAPI wishlist routes now use the NestJS-compatible `/api/v1/products/me/wishlists` prefix. Listing, creation, item addition, and item deletion use the same route shapes; duplicate additions return `409`, and deletion identifies the wishlist item by its item ID. Ownership is checked before item operations. PostgreSQL integration tests cover these route and response contracts.
