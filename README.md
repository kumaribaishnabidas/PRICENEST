# PRICENEST

PRICENEST is an intelligent price comparison platform. It helps shoppers compare equivalent products across retailers, understand price history, save products, and receive useful price-drop alerts.

## Project status

This repository is being established as a modular TypeScript application. The initial backend foundation uses NestJS, PostgreSQL, Prisma, and Docker Compose. Retailer integrations and live price collection will be introduced only through approved data sources.

## Architecture

- **Web:** Next.js + TypeScript
- **Mobile:** React Native + Expo
- **Backend:** NestJS + TypeScript (modular monolith)
- **Database:** PostgreSQL + Prisma
- **Background work:** Redis + BullMQ
- **API:** REST under `/api/v1`, documented with OpenAPI
- **Testing:** Jest, Supertest, Playwright
- **Delivery:** Docker Compose and GitHub Actions

The backend and background worker will remain separate processes within one codebase. Microservices are intentionally out of scope for the initial release.

## Price-data principles

1. Keep canonical products separate from retailer-specific listings.
2. Match variants carefully; size, model, storage, colour, pack quantity, and other material attributes matter.
3. Store price observations with source, currency, observation time, availability, and freshness metadata.
4. Prefer official retailer APIs, approved affiliate feeds, and permitted data providers.
5. Never describe seeded or fixture prices as live retailer prices.
6. Never invent prices, discounts, specifications, stock status, or delivery charges.

## Local development

Requirements: Node.js 20+, npm, and Docker Desktop.

1. Copy `.env.example` to `.env` and adjust values if needed.
2. Start local dependencies: `docker compose up -d`.
3. Install backend dependencies: `cd backend && npm install`.
4. Generate Prisma Client: `npx prisma generate`.
5. Apply migrations when the initial migration is added: `npx prisma migrate dev`.
6. Start the API: `npm run start:dev`.

The initial health endpoint is `GET /api/v1/health`.

## Repository layout

- `backend/` — NestJS API, Prisma schema, integrations, and tests
- `web/` — Next.js + TypeScript web client
- `apps/mobile/` — planned Expo client
- `packages/shared-types/` — planned shared API contracts
- `docs/` — architecture, data policy, and integration notes
- `infrastructure/` — deployment assets

## Responsible data collection

PRICENEST will use retailer-approved or otherwise permitted sources. It will not depend on bypassing access controls or collecting data in ways prohibited by a provider. Each offer should identify its source and when it was last observed.

## License

No license has been selected yet. Until a license is added, standard copyright applies to this repository.

## Product and engineering standards

- [Product, technical and UX specification](docs/product-and-ux-spec.md)
- [Security hardening checklist](docs/security-hardening-checklist.md)
- [API rate limiting](docs/api-rate-limiting.md)
- [Design, UX and launch standards](docs/design-and-launch-standards.md)
- [Launch readiness checklist](docs/launch-readiness-checklist.md)
- [AI-assisted maintenance and cleanup prompt](docs/ai-assisted-maintenance.md)

The web client now includes a working sign-in/registration flow, catalogue search, and verified-offer display backed by the API. The mobile client remains planned. Configure CORS_ORIGINS to include the web origin before local browser use.


## Web client

See [web/README.md](web/README.md) for setup. Copy `web/.env.example` to `web/.env.local`, install dependencies in `web/`, and run `npm run dev`. The API must be running and its CORS allowlist must include `http://localhost:3000`.
