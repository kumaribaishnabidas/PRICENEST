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

## Current scope and next implementation step

These endpoints persist customer intent in PostgreSQL and enforce ownership at the API boundary. They do not yet evaluate alerts, send notifications, or pause/archive alerts. Alert evaluation should compare the target against fresh observations for the exact variant and currency, then enqueue notifications through the worker rather than sending messages inside an HTTP request.

## Error responses

- `400`: invalid request fields.
- `401`: missing or invalid access token.
- `404`: referenced wishlist, item, or active variant was not found.
- `409`: duplicate wishlist item.
