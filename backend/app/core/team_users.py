"""Team users — DB-backed with bundled JSON seed."""

from __future__ import annotations

import json
import logging
from functools import lru_cache
from pathlib import Path

from app.core.config import settings
from app.core.security import hash_password, verify_password

logger = logging.getLogger(__name__)
_BUNDLED = Path(__file__).resolve().parent.parent / "data" / "team_users.json"
_DEFAULT_ADMIN = "admin55826"


def _valid_bcrypt(h: str) -> bool:
    return isinstance(h, str) and h.startswith("$2") and len(h) >= 59


def _repair_hash(h: str) -> str:
    h = h.strip()
    if _valid_bcrypt(h):
        return h
    if h.startswith("2b$") or h.startswith("2a$"):
        return f"${h}"
    return h


def bundled_seed_users() -> dict[str, tuple[str, str]]:
    """username -> (password_hash, role)"""
    users: dict[str, tuple[str, str]] = {}
    if not _BUNDLED.is_file():
        return users
    try:
        data = json.loads(_BUNDLED.read_text(encoding="utf-8"))
    except Exception as exc:
        logger.warning("bundled team_users.json unreadable: %s", exc)
        return users
    if not isinstance(data, dict):
        return users
    for name, val in data.items():
        role = "user"
        h = ""
        if isinstance(val, str):
            h = _repair_hash(val)
        elif isinstance(val, dict):
            h = _repair_hash(str(val.get("password_hash") or val.get("hash") or ""))
            role = str(val.get("role") or "user")
        if _valid_bcrypt(h):
            users[str(name).strip()] = (h, role)
    # Only admin55826 may be admin — ignore role flags on other bundled users
    for name in list(users.keys()):
        h, _ = users[name]
        users[name] = (h, "admin" if name == _DEFAULT_ADMIN else "user")
    return users


async def seed_team_users_if_empty(session) -> int:
    from sqlalchemy import func, select

    from app.models.team import TeamUser

    existing_count = await session.scalar(select(func.count()).select_from(TeamUser)) or 0
    if existing_count > 0:
        return 0
    seeded = 0
    for username, (h, role) in bundled_seed_users().items():
        if await session.get(TeamUser, username):
            continue
        session.add(TeamUser(username=username, password_hash=h, role=role, is_active=True))
        seeded += 1
    raw = (settings.amina_team_users_json or "").strip()
    if raw:
        try:
            parsed = json.loads(raw)
            if isinstance(parsed, dict):
                for name, val in parsed.items():
                    h = val if isinstance(val, str) else str((val or {}).get("password_hash", ""))
                    h = _repair_hash(h)
                    if not _valid_bcrypt(h) or await session.get(TeamUser, str(name).strip()):
                        continue
                    session.add(TeamUser(username=str(name).strip(), password_hash=h, role="user", is_active=True))
                    seeded += 1
        except json.JSONDecodeError:
            pass
    # admin55826 seeded on every startup via ensure_admin_account
    return seeded


async def get_user_record(session, username: str):
    from sqlalchemy import select

    from app.models.team import TeamUser

    name = username.strip()
    row = await session.get(TeamUser, name)
    if row:
        return row
    for u in (await session.execute(select(TeamUser))).scalars().all():
        if u.username.lower() == name.lower():
            return u
    for u, (h, role) in bundled_seed_users().items():
        if u.lower() == name.lower():
            return TeamUser(username=u, password_hash=h, role=role, is_active=True)
    return None


async def ensure_admin_account(session) -> None:
    """Ensure admin55826 exists (from .env hash) and is the sole admin."""
    from sqlalchemy import select

    from app.models.team import TeamUser

    admin_name = _DEFAULT_ADMIN
    legacy_hash = _repair_hash((settings.amina_auth_password_hash or "").strip())
    row = await session.get(TeamUser, admin_name)
    if not row and _valid_bcrypt(legacy_hash):
        session.add(TeamUser(username=admin_name, password_hash=legacy_hash, role="admin", is_active=True))
        row = await session.get(TeamUser, admin_name)
    if row:
        row.role = "admin"
        row.is_active = True
    for u in (await session.execute(select(TeamUser))).scalars().all():
        if u.username != admin_name and u.role == "admin":
            u.role = "user"


async def ensure_default_roles(session) -> None:
    await ensure_admin_account(session)


async def authenticate_team_user(session, username: str, password: str) -> TeamUser | None:
    row = await get_user_record(session, username)
    if not row or not row.is_active:
        return None
    if verify_password(password, row.password_hash):
        return row
    return None


async def is_admin(session, username: str) -> bool:
    row = await get_user_record(session, username)
    return bool(row and row.is_active and row.role == "admin")


async def canonical_username(session, username: str) -> str:
    row = await get_user_record(session, username)
    return row.username if row else username.strip()


def team_user_count_sync() -> int:
    return len(bundled_seed_users())
