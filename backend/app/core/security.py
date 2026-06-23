from __future__ import annotations

import bcrypt
from datetime import UTC, datetime, timedelta

from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from jose import JWTError, jwt
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import settings
from app.core.database import get_db

ALGORITHM = "HS256"
bearer_scheme = HTTPBearer(auto_error=False)


def hash_password(password: str) -> str:
    return bcrypt.hashpw(password.encode(), bcrypt.gensalt()).decode()


def verify_password(plain: str, hashed: str) -> bool:
    try:
        return bcrypt.checkpw(plain.encode(), hashed.encode())
    except ValueError:
        return False


def create_access_token(username: str, role: str = "user", session_id: str | None = None) -> str:
    now = datetime.now(UTC)
    expire = now + timedelta(hours=settings.amina_session_hours)
    payload = {"sub": username, "role": role, "exp": expire, "iat": now}
    if session_id:
        payload["sid"] = session_id
    return jwt.encode(payload, settings.amina_session_secret, algorithm=ALGORITHM)


def decode_token(token: str) -> dict | None:
    try:
        payload = jwt.decode(token, settings.amina_session_secret, algorithms=[ALGORITHM])
        sub = payload.get("sub")
        if not isinstance(sub, str):
            return None
        role = payload.get("role", "user")
        sid = payload.get("sid")
        return {
            "username": sub,
            "role": role if isinstance(role, str) else "user",
            "session_id": sid if isinstance(sid, str) else None,
        }
    except JWTError:
        return None


def session_id_from_request(creds: HTTPAuthorizationCredentials | None) -> str | None:
    if not creds or creds.scheme.lower() != "bearer":
        return None
    data = decode_token(creds.credentials)
    return data.get("session_id") if data else None


async def require_team_user(
    creds: HTTPAuthorizationCredentials | None = Depends(bearer_scheme),
    db: AsyncSession = Depends(get_db),
) -> str:
    if not creds or creds.scheme.lower() != "bearer":
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authentication required",
            headers={"WWW-Authenticate": "Bearer"},
        )
    data = decode_token(creds.credentials)
    if not data:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid token")
    from app.core.team_users import get_user_record

    row = await get_user_record(db, data["username"])
    if not row or not row.is_active:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid token")
    return row.username


async def require_admin(
    user: str = Depends(require_team_user),
    db: AsyncSession = Depends(get_db),
) -> str:
    from app.core.team_users import is_admin

    if not await is_admin(db, user):
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Admin access required")
    return user
