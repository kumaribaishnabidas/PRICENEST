# Product Variant API

## Create a product variant

`POST /api/v1/products/:productId/variants`

Requires a valid access token:

`Authorization: Bearer <access-token>`

Example request:

```json
{
  "sku": "PHONE-BLK-256",
  "gtin": "8901234567890",
  "mpn": "MODEL-256-BLK",
  "attributes": {
    "colour": "black",
    "storage": "256GB"
  }
}
```

All fields are optional, but a variant should carry enough attributes to distinguish it from other variants. GTIN, when supplied, must contain 8 to 14 digits and must not already be assigned to another variant.

The endpoint verifies that the parent product exists. It does not publish or activate the product: newly created products remain subject to the existing review workflow. A successful response returns the created variant.

## Error responses

- `401`: missing or invalid access token.
- `404`: parent product does not exist.
- `409`: supplied GTIN is already assigned to a variant.
- `400`: request validation failed.

## Matching policy

A variant represents one materially distinct sellable configuration. Attributes such as colour, capacity, size, model number or pack quantity should be recorded where relevant. Retailer listings should only be attached to the exact matching variant; do not combine prices for different configurations.

GTIN uniqueness is enforced by both an application-level pre-check and a PostgreSQL unique index. The database constraint protects against concurrent requests. Before applying the migration to an existing database, check for duplicate non-null GTIN values and resolve them; migration execution is not automatic in this repository. A review path is still required for shared or invalid identifiers.
