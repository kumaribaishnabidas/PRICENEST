from datetime import datetime
from decimal import Decimal
from sqlalchemy import DateTime, Enum as SAEnum, ForeignKey, Index, JSON, Numeric, String, Text, UniqueConstraint, func
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column

class Base(DeclarativeBase):
    pass

class User(Base):
    __tablename__ = "User"
    id: Mapped[str] = mapped_column(String, primary_key=True)
    email: Mapped[str] = mapped_column(String, unique=True, index=True)
    password_hash: Mapped[str] = mapped_column("passwordHash", String)
    full_name: Mapped[str] = mapped_column("fullName", String)
    created_at: Mapped[datetime] = mapped_column("createdAt", DateTime, server_default=func.now())
    updated_at: Mapped[datetime] = mapped_column("updatedAt", DateTime, server_default=func.now())

class RefreshSession(Base):
    __tablename__ = "RefreshSession"
    __table_args__ = (Index("RefreshSession_userId_expiresAt_idx", "userId", "expiresAt"),)
    id: Mapped[str] = mapped_column(String, primary_key=True)
    user_id: Mapped[str] = mapped_column("userId", ForeignKey("User.id", ondelete="CASCADE"))
    token_hash: Mapped[str] = mapped_column("tokenHash", String, unique=True)
    expires_at: Mapped[datetime] = mapped_column("expiresAt", DateTime)
    revoked_at: Mapped[datetime | None] = mapped_column("revokedAt", DateTime, nullable=True)
    created_at: Mapped[datetime] = mapped_column("createdAt", DateTime, server_default=func.now())


class Retailer(Base):
    __tablename__ = "Retailer"
    id: Mapped[str] = mapped_column(String, primary_key=True)
    name: Mapped[str] = mapped_column(String)
    website_url: Mapped[str | None] = mapped_column("websiteUrl", String, nullable=True)
    status: Mapped[str] = mapped_column(SAEnum("ACTIVE", "PAUSED", "DISABLED", name="RetailerStatus"), default="ACTIVE")
    created_at: Mapped[datetime] = mapped_column("createdAt", DateTime, server_default=func.now())

class Product(Base):
    __tablename__ = "Product"
    id: Mapped[str] = mapped_column(String, primary_key=True)
    name: Mapped[str] = mapped_column(String)
    brand: Mapped[str | None] = mapped_column(String, nullable=True)
    description: Mapped[str | None] = mapped_column(Text, nullable=True)
    category: Mapped[str | None] = mapped_column(String, nullable=True)
    status: Mapped[str] = mapped_column(SAEnum("ACTIVE", "INACTIVE", "NEEDS_REVIEW", name="ProductStatus"), default="NEEDS_REVIEW")
    created_at: Mapped[datetime] = mapped_column("createdAt", DateTime, server_default=func.now())
    updated_at: Mapped[datetime] = mapped_column("updatedAt", DateTime, server_default=func.now())

class ProductVariant(Base):
    __tablename__ = "ProductVariant"
    __table_args__ = (
        Index("ProductVariant_productId_idx", "productId"),
    )
    id: Mapped[str] = mapped_column(String, primary_key=True)
    product_id: Mapped[str] = mapped_column("productId", ForeignKey("Product.id", ondelete="CASCADE"))
    sku: Mapped[str | None] = mapped_column(String, nullable=True)
    gtin: Mapped[str | None] = mapped_column(String, unique=True, nullable=True)
    mpn: Mapped[str | None] = mapped_column(String, nullable=True)
    attributes: Mapped[dict | None] = mapped_column(JSON, nullable=True)

class RetailerListing(Base):
    __tablename__ = "RetailerListing"
    __table_args__ = (
        UniqueConstraint("retailerId", "externalId", name="RetailerListing_retailerId_externalId_key"),
        Index("RetailerListing_productVariantId_idx", "productVariantId"),
        Index("RetailerListing_verificationStatus_createdAt_idx", "verificationStatus", "createdAt"),
    )
    id: Mapped[str] = mapped_column(String, primary_key=True)
    retailer_id: Mapped[str] = mapped_column("retailerId", ForeignKey("Retailer.id", ondelete="RESTRICT"))
    product_variant_id: Mapped[str] = mapped_column("productVariantId", ForeignKey("ProductVariant.id", ondelete="RESTRICT"))
    external_id: Mapped[str | None] = mapped_column("externalId", String, nullable=True)
    product_url: Mapped[str] = mapped_column("productUrl", String)
    title_at_source: Mapped[str] = mapped_column("titleAtSource", String)
    currency: Mapped[str] = mapped_column(String)
    verification_status: Mapped[str] = mapped_column("verificationStatus", SAEnum("PENDING", "VERIFIED", "REJECTED", name="ListingVerificationStatus"), default="PENDING")
    verification_reviewed_at: Mapped[datetime | None] = mapped_column("verificationReviewedAt", DateTime, nullable=True)
    created_at: Mapped[datetime] = mapped_column("createdAt", DateTime, server_default=func.now())

class PriceObservation(Base):
    __tablename__ = "PriceObservation"
    __table_args__ = (
        UniqueConstraint("listingId", "externalObservationId", name="PriceObservation_listingId_externalObservationId_key"),
        Index("PriceObservation_listingId_observedAt_idx", "listingId", "observedAt"),
    )
    id: Mapped[str] = mapped_column(String, primary_key=True)
    listing_id: Mapped[str] = mapped_column("listingId", ForeignKey("RetailerListing.id", ondelete="CASCADE"))
    amount: Mapped[Decimal] = mapped_column(Numeric(12, 2))
    currency: Mapped[str] = mapped_column(String)
    availability: Mapped[str | None] = mapped_column(String, nullable=True)
    source_label: Mapped[str] = mapped_column("sourceLabel", String)
    observed_at: Mapped[datetime] = mapped_column("observedAt", DateTime)
    collected_at: Mapped[datetime] = mapped_column("collectedAt", DateTime, server_default=func.now())
    shipping_amount: Mapped[Decimal | None] = mapped_column("shippingAmount", Numeric(12, 2), nullable=True)
    external_observation_id: Mapped[str | None] = mapped_column("externalObservationId", String, nullable=True)


class PriceIngestionAudit(Base):
    __tablename__ = "PriceIngestionAudit"
    __table_args__ = (
        Index("PriceIngestionAudit_retailerId_createdAt_idx", "retailerId", "createdAt"),
        Index("PriceIngestionAudit_listingId_createdAt_idx", "listingId", "createdAt"),
    )
    id: Mapped[str] = mapped_column(String, primary_key=True)
    retailer_id: Mapped[str] = mapped_column("retailerId", ForeignKey("Retailer.id", ondelete="RESTRICT"))
    listing_id: Mapped[str] = mapped_column("listingId", ForeignKey("RetailerListing.id", ondelete="RESTRICT"))
    external_observation_id: Mapped[str | None] = mapped_column("externalObservationId", String, nullable=True)
    outcome: Mapped[str] = mapped_column(SAEnum("ACCEPTED", "DUPLICATE", name="PriceIngestionOutcome"))
    created_at: Mapped[datetime] = mapped_column("createdAt", DateTime, server_default=func.now())


class PriceAlert(Base):
    __tablename__ = "PriceAlert"
    __table_args__ = (Index("PriceAlert_userId_status_idx", "userId", "status"),)
    id: Mapped[str] = mapped_column(String, primary_key=True)
    user_id: Mapped[str] = mapped_column("userId", ForeignKey("User.id", ondelete="CASCADE"))
    product_variant_id: Mapped[str] = mapped_column("productVariantId", String)
    target_amount: Mapped[Decimal] = mapped_column("targetAmount", Numeric(12, 2))
    currency: Mapped[str] = mapped_column(String)
    status: Mapped[str] = mapped_column(SAEnum("ACTIVE", "PAUSED", "TRIGGERED", "ARCHIVED", name="AlertStatus"), default="ACTIVE")
    created_at: Mapped[datetime] = mapped_column("createdAt", DateTime, server_default=func.now())


class AlertNotification(Base):
    __tablename__ = "AlertNotification"
    __table_args__ = (
        UniqueConstraint("priceAlertId", name="AlertNotification_priceAlertId_key"),
        Index("AlertNotification_status_createdAt_idx", "status", "createdAt"),
        Index("AlertNotification_status_nextAttemptAt_idx", "status", "nextAttemptAt"),
        Index("AlertNotification_status_lockedAt_idx", "status", "lockedAt"),
    )
    id: Mapped[str] = mapped_column(String, primary_key=True)
    user_id: Mapped[str] = mapped_column("userId", ForeignKey("User.id", ondelete="CASCADE"))
    price_alert_id: Mapped[str] = mapped_column("priceAlertId", ForeignKey("PriceAlert.id", ondelete="CASCADE"))
    status: Mapped[str] = mapped_column(SAEnum("PENDING", "PROCESSING", "SENT", "FAILED", name="NotificationDeliveryStatus"), default="PENDING")
    attempts: Mapped[int] = mapped_column(default=0)
    last_error: Mapped[str | None] = mapped_column("lastError", String, nullable=True)
    next_attempt_at: Mapped[datetime | None] = mapped_column("nextAttemptAt", DateTime, nullable=True, server_default=func.now())
    locked_at: Mapped[datetime | None] = mapped_column("lockedAt", DateTime, nullable=True)
    created_at: Mapped[datetime] = mapped_column("createdAt", DateTime, server_default=func.now())
    updated_at: Mapped[datetime] = mapped_column("updatedAt", DateTime, server_default=func.now())
    sent_at: Mapped[datetime | None] = mapped_column("sentAt", DateTime, nullable=True)


class Wishlist(Base):
    __tablename__ = "Wishlist"
    id: Mapped[str] = mapped_column(String, primary_key=True)
    user_id: Mapped[str] = mapped_column("userId", ForeignKey("User.id", ondelete="CASCADE"))
    name: Mapped[str] = mapped_column(String)
    created_at: Mapped[datetime] = mapped_column("createdAt", DateTime, server_default=func.now())


class WishlistItem(Base):
    __tablename__ = "WishlistItem"
    __table_args__ = (
        UniqueConstraint("wishlistId", "variantId", name="WishlistItem_wishlistId_variantId_key"),
        Index("WishlistItem_wishlistId_idx", "wishlistId"),
    )
    id: Mapped[str] = mapped_column(String, primary_key=True)
    wishlist_id: Mapped[str] = mapped_column("wishlistId", ForeignKey("Wishlist.id", ondelete="CASCADE"))
    variant_id: Mapped[str] = mapped_column("variantId", ForeignKey("ProductVariant.id", ondelete="CASCADE"))
    added_at: Mapped[datetime] = mapped_column("addedAt", DateTime, server_default=func.now())
