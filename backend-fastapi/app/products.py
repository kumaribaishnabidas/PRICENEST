from datetime import datetime, timezone
from decimal import Decimal

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.database import get_session
from app.models import PriceObservation, Product, ProductVariant, Retailer, RetailerListing

router = APIRouter(prefix="/api/v1/products", tags=["products"])

@router.get("")
async def search_products(
    q: str | None = Query(default=None, max_length=200),
    category: str | None = Query(default=None, max_length=100),
    limit: int = Query(default=20, ge=1, le=50),
    session: AsyncSession = Depends(get_session),
):
    statement = select(Product).where(Product.status == "ACTIVE")
    if category and category.strip():
        statement = statement.where(func.lower(Product.category) == category.strip().lower())
    if q and q.strip():
        term = f"%{q.strip()}%"
        statement = statement.where(Product.name.ilike(term) | Product.brand.ilike(term) | Product.description.ilike(term))
    products = (await session.scalars(statement.order_by(Product.name.asc()).limit(limit))).all()
    if not products:
        return []
    product_ids = [item.id for item in products]
    variants = (await session.scalars(select(ProductVariant).where(ProductVariant.product_id.in_(product_ids)).order_by(ProductVariant.id.asc()))).all()
    variant_ids = [item.id for item in variants]
    listings = []
    if variant_ids:
        listings = (await session.scalars(
            select(RetailerListing).join(Retailer, Retailer.id == RetailerListing.retailer_id)
            .where(RetailerListing.product_variant_id.in_(variant_ids), RetailerListing.verification_status == "VERIFIED", Retailer.status == "ACTIVE")
            .order_by(RetailerListing.created_at.desc())
        )).all()
    listing_ids = [item.id for item in listings]
    observations = []
    if listing_ids:
        latest = select(
            PriceObservation.id.label("id"),
            func.row_number().over(partition_by=PriceObservation.listing_id,
                order_by=(PriceObservation.observed_at.desc(), PriceObservation.collected_at.desc())).label("position"),
        ).where(PriceObservation.listing_id.in_(listing_ids)).subquery()
        observations = (await session.scalars(select(PriceObservation).join(latest, PriceObservation.id == latest.c.id).where(latest.c.position == 1))).all()
    retailer_ids = list({item.retailer_id for item in listings})
    retailer_rows = (await session.scalars(select(Retailer).where(Retailer.id.in_(retailer_ids)))).all() if retailer_ids else []
    retailers = {item.id: item for item in retailer_rows}
    latest_by_listing = {item.listing_id: item for item in observations}
    listings_by_variant = {}
    for listing in listings:
        retailer = retailers.get(listing.retailer_id)
        observation = latest_by_listing.get(listing.id)
        listings_by_variant.setdefault(listing.product_variant_id, []).append({
            "id": listing.id, "productUrl": listing.product_url, "titleAtSource": listing.title_at_source,
            "currency": listing.currency, "retailer": None if retailer is None else {
                "id": retailer.id, "name": retailer.name, "websiteUrl": retailer.website_url,
            },
            "observations": [] if observation is None else [{
                "id": observation.id, "amount": str(observation.amount), "currency": observation.currency,
                "availability": observation.availability, "sourceLabel": observation.source_label,
                "observedAt": observation.observed_at, "collectedAt": observation.collected_at,
                "shippingAmount": None if observation.shipping_amount is None else str(observation.shipping_amount),
            }],
        })
    variants_by_product = {}
    for variant in variants:
        variants_by_product.setdefault(variant.product_id, []).append({
            "id": variant.id, "sku": variant.sku, "gtin": variant.gtin, "mpn": variant.mpn,
            "attributes": variant.attributes, "listings": listings_by_variant.get(variant.id, []),
        })
    return [{
        "id": item.id, "name": item.name, "brand": item.brand, "description": item.description,
        "category": item.category, "status": item.status, "createdAt": item.created_at,
        "updatedAt": item.updated_at, "variants": variants_by_product.get(item.id, []),
    } for item in products]

@router.get("/listings/{listing_id}/history")
async def price_history(
    listing_id: str,
    limit: int = Query(default=30, ge=1, le=100),
    session: AsyncSession = Depends(get_session),
):
    listing = await session.scalar(
        select(RetailerListing).join(Retailer, Retailer.id == RetailerListing.retailer_id)
        .join(ProductVariant, ProductVariant.id == RetailerListing.product_variant_id)
        .join(Product, Product.id == ProductVariant.product_id)
        .where(
            RetailerListing.id == listing_id,
            RetailerListing.verification_status == "VERIFIED",
            Retailer.status == "ACTIVE",
            Product.status == "ACTIVE",
        )
    )
    if listing is None:
        raise HTTPException(status_code=404, detail="Product listing was not found.")
    observations = (await session.scalars(
        select(PriceObservation).where(PriceObservation.listing_id == listing.id)
        .order_by(PriceObservation.observed_at.desc()).limit(limit)
    )).all()
    return [{
        "id": item.id, "amount": str(item.amount), "currency": item.currency,
        "availability": item.availability, "sourceLabel": item.source_label,
        "observedAt": item.observed_at, "collectedAt": item.collected_at,
        "shippingAmount": None if item.shipping_amount is None else str(item.shipping_amount),
    } for item in observations]

@router.get("/variants/{variant_id}/compare")
async def compare_variant(variant_id: str, session: AsyncSession = Depends(get_session)):
    variant = await session.scalar(select(ProductVariant).join(
        Product, Product.id == ProductVariant.product_id
    ).where(ProductVariant.id == variant_id, Product.status == "ACTIVE"))
    if variant is None:
        raise HTTPException(status_code=404, detail="Active product variant was not found.")
    product = await session.get(Product, variant.product_id)
    listings = (await session.scalars(
        select(RetailerListing).join(Retailer, Retailer.id == RetailerListing.retailer_id)
        .where(RetailerListing.product_variant_id == variant_id,
               RetailerListing.verification_status == "VERIFIED", Retailer.status == "ACTIVE")
    )).all()
    comparisons = []
    for listing in listings:
        latest = await session.scalar(select(PriceObservation).where(
            PriceObservation.listing_id == listing.id
        ).order_by(PriceObservation.observed_at.desc(), PriceObservation.collected_at.desc()).limit(1))
        if latest is None:
            continue
        retailer = await session.get(Retailer, listing.retailer_id)
        age_ms = (datetime.now(timezone.utc).replace(tzinfo=None) - latest.observed_at).total_seconds() * 1000
        comparisons.append({
            "listingId": listing.id,
            "retailer": {"id": retailer.id, "name": retailer.name, "websiteUrl": retailer.website_url},
            "productUrl": listing.product_url, "titleAtSource": listing.title_at_source,
            "currency": latest.currency, "amount": str(latest.amount),
            "shippingAmount": None if latest.shipping_amount is None else str(latest.shipping_amount),
            "totalAmount": str(latest.amount + (latest.shipping_amount or Decimal("0"))),
            "availability": latest.availability, "sourceLabel": latest.source_label,
            "observedAt": latest.observed_at, "collectedAt": latest.collected_at,
            "ageMinutes": int(age_ms // 60000) if age_ms >= 0 else None,
            "isFresh": 0 <= age_ms <= 24 * 60 * 60 * 1000,
        })
    currencies = list(dict.fromkeys(item["currency"] for item in comparisons))
    return {
        "variant": {
            "id": variant.id, "sku": variant.sku, "gtin": variant.gtin,
            "mpn": variant.mpn, "attributes": variant.attributes,
            "product": {"id": product.id, "name": product.name, "brand": product.brand},
        },
        "freshnessThresholdHours": 24,
        "currencyGroups": [{
            "currency": currency,
            "offers": sorted((item for item in comparisons if item["currency"] == currency),
                key=lambda item: Decimal(item["totalAmount"])),
        } for currency in currencies],
        "listingsWithoutObservations": len(listings) - len(comparisons),
    }

@router.get("/{product_id}")
async def get_product(product_id: str, session: AsyncSession = Depends(get_session)):
    product = await session.scalar(select(Product).where(
        Product.id == product_id, Product.status == "ACTIVE"
    ))
    if product is None:
        raise HTTPException(status_code=404, detail="Product was not found.")
    variants = (await session.scalars(
        select(ProductVariant).where(ProductVariant.product_id == product.id)
        .order_by(ProductVariant.id.asc())
    )).all()
    variant_ids = [item.id for item in variants]
    listings = []
    if variant_ids:
        listings = (await session.scalars(
            select(RetailerListing).join(Retailer, Retailer.id == RetailerListing.retailer_id)
            .where(
                RetailerListing.product_variant_id.in_(variant_ids),
                RetailerListing.verification_status == "VERIFIED",
                Retailer.status == "ACTIVE",
            ).order_by(RetailerListing.created_at.desc())
        )).all()
    listing_ids = [item.id for item in listings]
    observations = []
    if listing_ids:
        ranked = select(
            PriceObservation.id.label("id"),
            func.row_number().over(
                partition_by=PriceObservation.listing_id,
                order_by=(PriceObservation.observed_at.desc(), PriceObservation.collected_at.desc()),
            ).label("position"),
        ).where(PriceObservation.listing_id.in_(listing_ids)).subquery()
        observations = (await session.scalars(
            select(PriceObservation).join(ranked, PriceObservation.id == ranked.c.id)
            .where(ranked.c.position <= 20)
            .order_by(PriceObservation.observed_at.desc())
        )).all()
    retailer_ids = list({item.retailer_id for item in listings})
    retailer_rows = (await session.scalars(
        select(Retailer).where(Retailer.id.in_(retailer_ids))
    )).all() if retailer_ids else []
    retailers = {item.id: item for item in retailer_rows}
    history_by_listing: dict[str, list[dict]] = {}
    for item in observations:
        history_by_listing.setdefault(item.listing_id, []).append({
            "id": item.id, "amount": str(item.amount), "currency": item.currency,
            "availability": item.availability, "sourceLabel": item.source_label,
            "observedAt": item.observed_at, "collectedAt": item.collected_at,
            "shippingAmount": None if item.shipping_amount is None else str(item.shipping_amount),
        })
    listings_by_variant: dict[str, list[dict]] = {}
    for listing in listings:
        retailer = retailers.get(listing.retailer_id)
        listings_by_variant.setdefault(listing.product_variant_id, []).append({
            "id": listing.id, "productUrl": listing.product_url,
            "titleAtSource": listing.title_at_source, "currency": listing.currency,
            "retailer": None if retailer is None else {
                "id": retailer.id, "name": retailer.name, "websiteUrl": retailer.website_url,
            },
            "observations": history_by_listing.get(listing.id, []),
        })
    return {
        "id": product.id, "name": product.name, "brand": product.brand,
        "description": product.description, "category": product.category,
        "status": product.status, "createdAt": product.created_at,
        "updatedAt": product.updated_at,
        "variants": [{
            "id": item.id, "sku": item.sku, "gtin": item.gtin,
            "mpn": item.mpn, "attributes": item.attributes,
            "listings": listings_by_variant.get(item.id, []),
        } for item in variants],
    }
