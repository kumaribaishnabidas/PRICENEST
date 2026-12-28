from uuid import uuid4

import jwt
from fastapi import APIRouter, Depends, Header, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.database import get_session
from app.models import Product, ProductVariant, User, Wishlist, WishlistItem
from app.settings import settings

router = APIRouter(prefix="/api/v1/products/me/wishlists", tags=["wishlists"])


class WishlistCreate(BaseModel):
    name: str = Field(min_length=1, max_length=80)


class WishlistItemCreate(BaseModel):
    variantId: str = Field(min_length=1, max_length=128)


async def _authenticated_user_id(authorization: str | None, session: AsyncSession) -> str:
    if not authorization or not authorization.lower().startswith("bearer "):
        raise HTTPException(status_code=401, detail="Authentication is required.")
    token = authorization[7:].strip()
    try:
        payload = jwt.decode(token, settings.jwt_access_secret, algorithms=[settings.jwt_algorithm])
    except jwt.PyJWTError as exc:
        raise HTTPException(status_code=401, detail="Access token is invalid or expired.") from exc
    if payload.get("type") != "access" or not payload.get("sub"):
        raise HTTPException(status_code=401, detail="Access token is invalid.")
    user_id = payload["sub"]
    if await session.scalar(select(User.id).where(User.id == user_id)) is None:
        raise HTTPException(status_code=401, detail="User account is unavailable.")
    return user_id


async def _owned_wishlist(wishlist_id: str, user_id: str, session: AsyncSession) -> Wishlist:
    wishlist = await session.scalar(select(Wishlist).where(
        Wishlist.id == wishlist_id, Wishlist.user_id == user_id,
    ))
    if wishlist is None:
        raise HTTPException(status_code=404, detail="Wishlist was not found.")
    return wishlist


@router.get("")
async def list_wishlists(
    authorization: str | None = Header(default=None),
    session: AsyncSession = Depends(get_session),
):
    user_id = await _authenticated_user_id(authorization, session)
    wishlists = (await session.scalars(
        select(Wishlist).where(Wishlist.user_id == user_id).order_by(Wishlist.created_at.desc())
    )).all()
    result = []
    for wishlist in wishlists:
        items = (await session.scalars(
            select(WishlistItem).where(WishlistItem.wishlist_id == wishlist.id)
            .order_by(WishlistItem.added_at.desc())
        )).all()
        result.append({
            "id": wishlist.id, "userId": wishlist.user_id, "name": wishlist.name, "createdAt": wishlist.created_at,
            "items": [{"id": item.id, "wishlistId": item.wishlist_id, "variantId": item.variant_id, "addedAt": item.added_at} for item in items],
        })
    return result


@router.post("", status_code=201)
async def create_wishlist(
    body: WishlistCreate,
    authorization: str | None = Header(default=None),
    session: AsyncSession = Depends(get_session),
):
    user_id = await _authenticated_user_id(authorization, session)
    wishlist = Wishlist(id=str(uuid4()), user_id=user_id, name=body.name.strip())
    if not wishlist.name:
        raise HTTPException(status_code=422, detail="Wishlist name cannot be blank.")
    session.add(wishlist)
    await session.commit()
    await session.refresh(wishlist)
    return {"id": wishlist.id, "userId": wishlist.user_id, "name": wishlist.name, "createdAt": wishlist.created_at, "items": []}


@router.post("/{wishlist_id}/items", status_code=201)
async def add_wishlist_item(
    wishlist_id: str,
    body: WishlistItemCreate,
    authorization: str | None = Header(default=None),
    session: AsyncSession = Depends(get_session),
):
    user_id = await _authenticated_user_id(authorization, session)
    await _owned_wishlist(wishlist_id, user_id, session)
    variant_id = body.variantId.strip()
    if not variant_id:
        raise HTTPException(status_code=422, detail="variantId is required.")
    variant = await session.scalar(select(ProductVariant).join(
        Product, Product.id == ProductVariant.product_id,
    ).where(ProductVariant.id == variant_id, Product.status == "ACTIVE"))
    if variant is None:
        raise HTTPException(status_code=404, detail="Active product variant was not found.")
    existing = await session.scalar(select(WishlistItem).where(
        WishlistItem.wishlist_id == wishlist_id, WishlistItem.variant_id == variant_id,
    ))
    if existing is not None:
        raise HTTPException(status_code=409, detail="This variant is already in the wishlist.")
    item = WishlistItem(id=str(uuid4()), wishlist_id=wishlist_id, variant_id=variant_id)
    session.add(item)
    try:
        await session.commit()
    except IntegrityError:
        await session.rollback()
        existing = await session.scalar(select(WishlistItem).where(
            WishlistItem.wishlist_id == wishlist_id, WishlistItem.variant_id == variant_id,
        ))
        if existing is None:
            raise
        raise HTTPException(status_code=409, detail="This variant is already in the wishlist.")
    await session.refresh(item)
    return {"id": item.id, "wishlistId": wishlist_id, "variantId": variant_id, "addedAt": item.added_at}


@router.delete("/{wishlist_id}/items/{item_id}")
async def remove_wishlist_item(
    wishlist_id: str,
    item_id: str,
    authorization: str | None = Header(default=None),
    session: AsyncSession = Depends(get_session),
):
    user_id = await _authenticated_user_id(authorization, session)
    await _owned_wishlist(wishlist_id, user_id, session)
    item = await session.scalar(select(WishlistItem).where(
        WishlistItem.wishlist_id == wishlist_id, WishlistItem.id == item_id,
    ))
    if item is None:
        raise HTTPException(status_code=404, detail="Wishlist item was not found.")
    await session.delete(item)
    await session.commit()
    return {"deleted": True}
