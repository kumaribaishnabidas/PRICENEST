from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.settings import settings
from app.auth import router as auth_router
from app.products import router as products_router
from app.price_ingestion import router as price_ingestion_router
from app.wishlists import router as wishlists_router
from app.price_alerts import router as price_alerts_router

app = FastAPI(
    title="PRICENEST API",
    version="0.1.0",
    description="Versioned REST API. Domain routes are being migrated from the legacy service.",
    docs_url="/api/docs",
    openapi_url="/api/openapi.json",
)

allowed_origins = [origin.strip() for origin in settings.cors_origins.split(",") if origin.strip()]
app.add_middleware(
    CORSMiddleware,
    allow_origins=allowed_origins,
    allow_credentials=True,
    allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allow_headers=["Authorization", "Content-Type", "X-Organization-Id", "X-Price-Ingestion-Key", "X-Price-Operations-Key"],
)

@app.get("/api/v1/health", tags=["operations"])
async def health() -> dict[str, str]:
    return {"status": "ok", "service": "pricenest-api", "runtime": "python"}

app.include_router(auth_router)
app.include_router(products_router)
app.include_router(price_ingestion_router)
app.include_router(wishlists_router)
app.include_router(price_alerts_router)
