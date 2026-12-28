from fastapi import APIRouter, Depends, Query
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
        statement = statement.where(
            Product.name.ilike(term)
            | Product.brand.ilike(term)
            | Product.description.ilike(term)
        )
    products = (await session.scalars(statement.order_by(Product.name.asc()).limit(limit))).all()
    if not products:
        return []

    product_ids = [item.id for item in products]
    variants = (await session.scalars(
        select(ProductVariant).where(ProductVariant.product_id.in_(product_ids)).order_by(ProductVariant.id.asc())
    )).all()
    variant_ids = [item.id for item in variants]
    listings = []
    if variant_ids:
        listings = (await session.scalars(
            select(RetailerListing)
            .join(Retailer, Retailer.id == RetailerListing.retailer_id)
            .where(
                RetailerListing.product_variant_id.in_(variant_ids),
                RetailerListing.verification_status == "VERIFIED",
                Retailer.status == "ACTIVE",
            )
            .order_by(RetailerListing.created_at.desc())
        )).all()

    listing_ids = [item.id for item in listings]
    observations = []
    if listing_ids:
        latest_observation_ids = (
            select(
                PriceObservation.id.label("id"),
                func.row_number().over(
                    partition_by=PriceObservation.listing_id,
                    order_by=(PriceObservation.observed_at.desc(), PriceObservation.collected_at.desc()),
                ).label("position"),
            )
            .where(PriceObservation.listing_id.in_(listing_ids))
            .subquery()
        )
        observations = (await session.scalars(
            select(PriceObservation)
            .join(latest_observation_ids, PriceObservation.id == latest_observation_ids.c.id)
            .where(latest_observation_ids.c.position == 1)
        )).all()

    retailers = {}
    if listings:
        retailer_ids = list({item.retailer_id for item in listings})
        retailer_rows = (await session.scalars(select(Retailer).where(Retailer.id.in_(retailer_ids)))).all()
        retailers = {item.id: item for item in retailer_rows}

    latest_by_listing = {}
    for observation in observations:
        latest_by_listing.setdefault(observation.listing_id, observation)
    listings_by_variant = {}
    for listing in listings:
        retailer = retailers.get(listing.retailer_id)
        observation = latest_by_listing.get(listing.id)
        listings_by_variant.setdefault(listing.product_variant_id, []).append({
            "id": listing.id,
            "productUrl": listing.product_url,
            "titleAtSource": listing.title_at_source,
            "currency": listing.currency,
            "retailer": None if retailer is None else {
                "id": retailer.id,
                "name": retailer.name,
                "websiteUrl": retailer.website_url,
            },
            "observations": [] if observation is None else [{
                "id": observation.id,
                "amount": str(observation.amount),
                "currency": observation.currency,
                "availability": observation.availability,
                "sourceLabel": observation.source_label,
                "observedAt": observation.observed_at,
                "collectedAt": observation.collected_at,
                "shippingAmount": None if observation.shipping_amount is None else str(observation.shipping_amount),
            }],
        })

    variants_by_product = {}
    for variant in variants:
        variants_by_product.setdefault(variant.product_id, []).append({
            "id": variant.id,
            "sku": variant.sku,
            "gtin": variant.gtin,
            "mpn": variant.mpn,
            "attributes": variant.attributes,
            "listings": listings_by_variant.get(variant.id, []),
        })

    return [{
        "id": item.id,
        "name": item.name,
        "brand": item.brand,
        "description": item.description,
        "category": item.category,
        "status": item.status,
        "createdAt": item.created_at,
        "updatedAt": item.updated_at,
        "variants": variants_by_product.get(item.id, []),
    } for item in products]
