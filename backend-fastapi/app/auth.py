import hashlib
import secrets
from datetime import datetime, timedelta, timezone
from uuid import uuid4

import jwt
from fastapi import APIRouter, Depends, HTTPException
from pwdlib import PasswordHash
from sqlalchemy import select, update
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.database import get_session
from app.models import RefreshSession, User
from app.schemas import LoginRequest, RegisterRequest, RefreshRequest
from app.settings import settings

router = APIRouter(prefix="/api/v1/auth", tags=["authentication"])
password_hasher = PasswordHash.recommended()
ACCESS_SECONDS = settings.access_token_minutes * 60

def _db_now() -> datetime:
    return datetime.now(timezone.utc).replace(tzinfo=None)

def _hash_token(token: str) -> str:
    return hashlib.sha256(token.encode("utf-8")).hexdigest()

def _encode(payload: dict, secret: str, expires: timedelta) -> str:
    now = datetime.now(timezone.utc)
    return jwt.encode({**payload, "iat": now, "exp": now + expires}, secret, algorithm=settings.jwt_algorithm)

async def _issue_tokens(session: AsyncSession, user: User) -> dict:
    session_id = str(uuid4())
    access = _encode({"sub": user.id, "email": user.email, "type": "access"}, settings.jwt_access_secret, timedelta(seconds=ACCESS_SECONDS))
    refresh = _encode({"sub": user.id, "sid": session_id, "type": "refresh"}, settings.jwt_refresh_secret, timedelta(days=settings.refresh_token_days))
    session.add(RefreshSession(id=session_id, user_id=user.id, token_hash=_hash_token(refresh), expires_at=_db_now() + timedelta(days=settings.refresh_token_days)))
    await session.commit()
    return {"accessToken": access, "refreshToken": refresh, "tokenType": "Bearer", "expiresIn": ACCESS_SECONDS}

def _decode_refresh(token: str) -> dict:
    try:
        payload = jwt.decode(token, settings.jwt_refresh_secret, algorithms=[settings.jwt_algorithm])
    except jwt.PyJWTError as exc:
        raise HTTPException(status_code=401, detail="Refresh token is invalid or expired.") from exc
    if payload.get("type") != "refresh" or not payload.get("sub") or not payload.get("sid"):
        raise HTTPException(status_code=401, detail="Refresh token is invalid.")
    return payload

@router.post("/register", status_code=201)
async def register(body: RegisterRequest, session: AsyncSession = Depends(get_session)):
    email = str(body.email).lower()
    if await session.scalar(select(User.id).where(User.email == email)):
        raise HTTPException(status_code=409, detail="An account with this email already exists.")
    user = User(id=secrets.token_urlsafe(18), email=email, password_hash=password_hasher.hash(body.password), full_name=body.full_name.strip(), updated_at=_db_now())
    session.add(user)
    try:
        await session.flush()
        tokens = await _issue_tokens(session, user)
    except IntegrityError as exc:
        await session.rollback()
        raise HTTPException(status_code=409, detail="An account with this email already exists.") from exc
    return {"user": {"id": user.id, "email": user.email, "fullName": user.full_name}, **tokens}

@router.post("/login")
async def login(body: LoginRequest, session: AsyncSession = Depends(get_session)):
    user = await session.scalar(select(User).where(User.email == str(body.email).lower()))
    if user is None or not password_hasher.verify(body.password, user.password_hash):
        raise HTTPException(status_code=401, detail="Email or password is incorrect.")
    return {"user": {"id": user.id, "email": user.email, "fullName": user.full_name}, **(await _issue_tokens(session, user))}

@router.post("/refresh")
async def refresh(body: RefreshRequest, session: AsyncSession = Depends(get_session)):
    payload = _decode_refresh(body.refresh_token)
    now = datetime.now(timezone.utc)
    result = await session.execute(update(RefreshSession).where(
        RefreshSession.id == payload["sid"], RefreshSession.user_id == payload["sub"],
        RefreshSession.token_hash == _hash_token(body.refresh_token),
        RefreshSession.revoked_at.is_(None), RefreshSession.expires_at > now,
    ).values(revoked_at=now))
    if result.rowcount != 1:
        await session.rollback()
        raise HTTPException(status_code=401, detail="Refresh session has already been used, expired, or revoked.")
    user = await session.get(User, payload["sub"])
    if user is None:
        await session.rollback()
        raise HTTPException(status_code=401, detail="User account is unavailable.")
    return await _issue_tokens(session, user)

@router.post("/logout")
async def logout(body: RefreshRequest, session: AsyncSession = Depends(get_session)):
    try:
        payload = _decode_refresh(body.refresh_token)
        await session.execute(update(RefreshSession).where(
            RefreshSession.id == payload["sid"], RefreshSession.user_id == payload["sub"],
            RefreshSession.token_hash == _hash_token(body.refresh_token), RefreshSession.revoked_at.is_(None),
        ).values(revoked_at=_db_now()))
        await session.commit()
    except HTTPException:
        await session.rollback()
    return {"success": True}
