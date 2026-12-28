# Retailer integration health endpoint

The operational health endpoint is restricted to a separate operations credential. It is not available to ordinary customer JWT accounts or retailer ingestion credentials.

## Request

`GET /api/v1/integrations/operations/retailers/:retailerId/health`

Send the header:

`X-Price-Operations-Key: <operations-secret>`

Configure `PRICE_OPERATIONS_API_KEY` with a dedicated randomly generated secret containing at least 32 characters. Do not reuse a retailer ingestion key, JWT secret, or notification webhook token. Store it in the deployment secret manager and never commit the value.

## Response

The endpoint returns the retailer ID, name and status; number of configured listings; and accepted/duplicate ingestion event counts over the previous 24 hours. It also returns the timestamp and outcome of the most recent recorded ingestion event.

The endpoint does not return credentials, request headers, provider payloads, customer details, or individual audit records. Authentication failures are rejected before the controller runs and are not included in ingestion audit counts.

## Interpretation and limitations

- A retailer status other than `ACTIVE` means the ingestion guard will reject new observations.
- Zero accepted events does not by itself prove an integration is broken; the provider may have had no new observations.
- The latest event is the latest recorded accepted or duplicate event. Failed authentication attempts are not represented.
- This is an operational summary, not a complete monitoring or alerting system. External uptime checks, secret rotation procedures, and alert thresholds remain deployment responsibilities.

## Product catalogue moderation

Product submissions created through `POST /api/v1/products` remain in `NEEDS_REVIEW` and are not visible in public product search until approved.

These operational endpoints use the same dedicated `X-Price-Operations-Key` credential described above:

- `GET /api/v1/integrations/operations/products/pending-review?limit=50` — lists pending products and their submitted variants. The limit is between 1 and 100; an invalid value returns `400 Bad Request`.
- `PATCH /api/v1/integrations/operations/products/:productId/review` — approves or rejects a pending product.

Example approval request body:

```json
{ "status": "ACTIVE" }
```

Use `INACTIVE` to reject a submission. A decision is accepted only while the product remains in `NEEDS_REVIEW`; a repeated or stale decision returns a conflict rather than silently overwriting a later state. These endpoints do not create retailer listings or verify retailer claims; those remain separate workflows.


## Retailer listing verification

New retailer listings start in `PENDING` and are excluded from public product search, product details, price history, and price comparison until an operator verifies them. Existing listings are migrated as `VERIFIED` to preserve current catalogue behaviour.

The dedicated operations credential can review listings:

- `GET /api/v1/integrations/operations/listings/pending-review?limit=50` lists pending retailer listings with their retailer and matched product variant context.
- `PATCH /api/v1/integrations/operations/listings/:listingId/review` accepts `{ "status": "VERIFIED" }` or `{ "status": "REJECTED" }`.

Price ingestion is accepted only for verified listings. A listing can be reviewed once; stale or repeated decisions return `409 Conflict`. Verification confirms that the listing-to-variant association was reviewed operationally; it does not independently guarantee that every future retailer price observation is accurate.


## Product duplicate-candidate review

Operators can inspect possible duplicate catalogue records before approving a submission:

- `GET /api/v1/integrations/operations/products/:productId/match-candidates?limit=100`
- The limit must be an integer between 1 and 250.
- The response includes a score and explicit evidence for each candidate. Exact GTIN matches score 100; exact MPN plus brand matches score 90; normalized product name plus brand matches score 75, or 80 when category also matches. Two or more matching scalar variant attributes (string, number, or boolean) plus the same brand score 70. Nested attribute objects and arrays are ignored.
- Candidates are suggestions for human review only. The endpoint never merges products, moves variants, or changes publication status.
- Name-only matches are intentionally excluded to reduce false positives. The initial implementation uses deterministic exact normalized comparisons, not fuzzy or AI matching.
- Candidate retrieval is bounded to the most recently created active or pending products within the requested limit. A candidate outside that window will not be considered.

## Operational review audit trail

Successful product approval/rejection and retailer-listing verification/rejection decisions create an OperationsReviewAudit record in the same database transaction as the status update. Each record stores the entity type and ID, previous status, resulting status, and timestamp. Failed, stale, or repeated decisions do not create a success audit record.

The audit records the individual operator ID when a named operator makes the decision; machine-key decisions have a null actor because a shared credential cannot identify a person. The records can be queried with `GET /api/v1/integrations/operations/review-audits?entityType=PRODUCT&entityId=<id>&limit=50`. `entityType` is optional but, when supplied, must be `PRODUCT` or `RETAILER_LISTING`; `entityId` is optional; the limit is 1–100. Results are ordered by `createdAt` and then `id`, both descending, so records sharing a timestamp have a deterministic order. To fetch the next page, pass the last record's `id` as the `cursor` query parameter; the cursor record itself is excluded. An unknown cursor returns `400 Bad Request`.


## Named operations operators

The operations API now accepts either the existing high-entropy `X-Price-Operations-Key` for machine-to-machine integrations or a normal PRICENEST access token for an individually provisioned operator. A bearer-token caller must have an active row in `OperationsOperator`; ordinary registered users are not automatically granted operations access.

Initial bootstrap of the first `ADMIN` operator remains an out-of-band database operation after verifying the user's account. For example:

```sql
INSERT INTO "OperationsOperator" ("id", "userId", "role", "active", "updatedAt")
VALUES ('ops_<unique-id>', '<verified-user-id>', 'ADMIN', true, CURRENT_TIMESTAMP);
```

After bootstrap, a named `ADMIN` can manage assignments through these endpoints:

- `GET /api/v1/integrations/operations/operators` — list operator identity, role, active state, and account display details.
- `POST /api/v1/integrations/operations/operators` — create an assignment with `{ "userId": "<existing-user-id>", "role": "REVIEWER" }` or `ADMIN`; assignments start active. Unknown user IDs return `404`, and existing assignments return `409`.
- `PATCH /api/v1/integrations/operations/operators/:userId` — update `role`, `active`, or both. At least one field is required. Set `active` to `false` to revoke API access without deleting the assignment.

These management routes require a named `ADMIN` bearer-token session; machine-key callers and `REVIEWER` operators receive `403 Forbidden`. Active `REVIEWER` and `ADMIN` operators can inspect and review pending products and listings. Only a named `ADMIN` operator authenticated with a bearer access token can read the operations review-audit trail. A named `REVIEWER` and a machine-to-machine caller using the shared operations key receive `403 Forbidden` for audit history. Machine-key callers retain access to the existing integration and review workflows, but cannot manage operators or read the audit trail because the shared credential does not identify an accountable individual. The access token remains subject to its normal expiry and refresh-session revocation.

Product and retailer-listing review audit entries now include nullable `actorUserId`. A decision made with a named operator's bearer token records that user's ID. A machine-key decision has a null actor because a shared credential cannot reliably identify a person. Audit history returns the actor ID for attribution; clients can resolve the user's display details through an appropriately authorized user-management interface. This change does not expose passwords, token values, or shared credentials.
