# PRICENEST

PRICENEST is a price comparison platform that helps shoppers compare equivalent product variants across retailers, review price history, save products, and manage target-price alerts.

## Project status

The repository currently runs two backend implementations during a controlled migration: the established NestJS/Prisma service and a Python 3.12/FastAPI service. The Next.js web client continues to use the established NestJS API. FastAPI has a verified subset of authentication, catalogue, product detail, exact-variant comparison, price history, retailer-key ingestion, alert evaluation, and notification delivery.

Live retailer coverage is not configured. The platform must not describe seeded or test observations as live prices. Retailer feed permissions, source attribution, and refresh schedules must be established before public price claims or launch.

The project is **not production-ready**. Mobile delivery, remaining backend parity, approved live data sources, production security configuration, legal review, and deployment remain open. See [the delivery roadmap](docs/DELIVERY_ROADMAP.md) and [launch readiness checklist](docs/launch-readiness-checklist.md).

## Architecture

- **Web:** Next.js 15, React 19, TypeScript
- **Mobile target:** React Native with Expo SDK 51 (not yet implemented)
- **Current backend:** NestJS + TypeScript modular monolith
- **Migration backend:** Python 3.12, FastAPI, Pydantic v2, SQLAlchemy 2, Alembic
- **Database:** PostgreSQL 16; Prisma remains the current NestJS schema owner while SQLAlchemy mappings are verified
- **Background work:** Redis/BullMQ in the current service; Python notification worker is available as a separate process
- **Authentication:** JWT access/refresh sessions; Argon2 in FastAPI
- **API:** REST under `/api/v1`
- **Testing:** Jest, Pytest with PostgreSQL 16 CI, TypeScript checks, and Playwright
- **Delivery:** Docker Compose and GitHub Actions

The system is intentionally a modular monolith with separately run worker processes. Microservices are not part of the initial architecture.

## Price-data principles

1. Keep canonical products separate from retailer-specific listings.
2. Match variants carefully; model, size, storage, colour, pack quantity, and other material attributes matter.
3. Store append-only observations with source, currency, observation time, availability, and freshness metadata.
4. Prefer official retailer APIs, approved affiliate feeds, and permitted data providers.
5. Never describe seeded or fixture prices as live retailer prices.
6. Never invent prices, discounts, specifications, stock status, or delivery charges.

## Local development

Requirements: Python 3.12, Node.js 20+, npm, and Docker Desktop.

1. Copy `.env.example` to `.env` and configure local values.
2. Start local dependencies with `docker compose up -d`.
3. Install the FastAPI service: `cd backend-fastapi && pip install -e '.[dev]'`.
4. Configure `backend-fastapi/.env` from its example file and use distinct local secrets.
5. Start FastAPI: `uvicorn app.main:app --reload --port 3001`.
6. The API health endpoint is `GET /api/v1/health`. The web client still targets the NestJS service for product workflows not yet migrated.

See [web/README.md](web/README.md) for the Next.js client setup.

## Repository layout

- `backend-fastapi/` — target Python API, SQLAlchemy models, Alembic configuration, and Pytest suite
- `backend/` — current NestJS API, Prisma schema, retailer operations, and established domain operations
- `web/` — Next.js web client
- `docs/` — architecture, data policy, security, and delivery tracking

## Responsible data collection

Use retailer-approved or otherwise permitted sources. Do not bypass access controls or collect data contrary to provider terms. Every offer must identify its source and observation time.

## Engineering references

- [Product, technical and UX specification](docs/product-and-ux-spec.md)
- [Security hardening checklist](docs/security-hardening-checklist.md)
- [API rate limiting](docs/api-rate-limiting.md)
- [Design, UX and launch standards](docs/design-and-launch-standards.md)
- [Launch readiness checklist](docs/launch-readiness-checklist.md)
- [Delivery roadmap](docs/DELIVERY_ROADMAP.md)
- [Python backend migration](docs/python-backend-migration.md)

## License

No license has been selected. Until a license is added, standard copyright applies.
