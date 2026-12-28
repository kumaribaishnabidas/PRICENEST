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
