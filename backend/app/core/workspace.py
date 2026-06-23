"""Per-user workspace visibility — users see only their data unless admin or shared."""

from __future__ import annotations

from sqlalchemy import or_, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.business import Business
from app.models.team import WorkspaceShare


async def visible_owner_usernames(session: AsyncSession, username: str, *, is_admin: bool) -> list[str] | None:
    """None = admin sees all. Otherwise list of owner usernames this user may access."""
    if is_admin:
        return None
    owners = {username}
    rows = (
        await session.execute(
            select(WorkspaceShare.owner_username).where(WorkspaceShare.grantee_username == username)
        )
    ).scalars().all()
    owners.update(rows)
    return list(owners)


def apply_business_scope(q, visible_owners: list[str] | None):
    if visible_owners is None:
        return q
    return q.where(Business.owner_username.in_(visible_owners))


def user_owns_business(business: Business, username: str, visible_owners: list[str] | None) -> bool:
    if visible_owners is None:
        return True
    owner = business.owner_username
    return owner is not None and owner in visible_owners


async def load_visible_owners(session: AsyncSession, username: str, is_admin: bool) -> list[str] | None:
    return await visible_owner_usernames(session, username, is_admin=is_admin)
