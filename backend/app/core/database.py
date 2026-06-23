from collections.abc import AsyncGenerator

from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine
from sqlalchemy.orm import DeclarativeBase

from app.core.config import settings

engine = create_async_engine(settings.database_url, echo=settings.debug)
SessionLocal = async_sessionmaker(engine, expire_on_commit=False)


class Base(DeclarativeBase):
    pass


async def get_db() -> AsyncGenerator[AsyncSession, None]:
    async with SessionLocal() as session:
        yield session


async def purge_demo_leads() -> int:
    """Remove sample/demo businesses from production database."""
    async with engine.begin() as conn:
        await conn.execute(text(
            "DELETE FROM outreach_logs WHERE business_id IN ("
            "SELECT id FROM businesses WHERE source = 'demo_public' "
            "OR website ILIKE '%.example%' OR email ILIKE '%.example%'"
            ")"
        ))
        result = await conn.execute(text(
            "DELETE FROM businesses WHERE source = 'demo_public' "
            "OR website ILIKE '%.example%' OR email ILIKE '%.example%'"
        ))
        return result.rowcount or 0


async def migrate_schema() -> None:
    stmts = [
        "ALTER TABLE businesses ADD COLUMN IF NOT EXISTS owner_username VARCHAR(64)",
        "CREATE INDEX IF NOT EXISTS ix_businesses_owner_username ON businesses (owner_username)",
        "ALTER TABLE search_jobs ADD COLUMN IF NOT EXISTS owner_username VARCHAR(64)",
        "CREATE INDEX IF NOT EXISTS ix_search_jobs_owner_username ON search_jobs (owner_username)",
        "ALTER TABLE pure_finance_applications ADD COLUMN IF NOT EXISTS referred_by VARCHAR(64)",
        "CREATE INDEX IF NOT EXISTS ix_pure_finance_applications_referred_by ON pure_finance_applications (referred_by)",
        "ALTER TABLE team_users ADD COLUMN IF NOT EXISTS display_name VARCHAR(128)",
        "ALTER TABLE team_users ADD COLUMN IF NOT EXISTS email VARCHAR(256)",
        "ALTER TABLE team_users ADD COLUMN IF NOT EXISTS phone VARCHAR(32)",
        "ALTER TABLE team_users ADD COLUMN IF NOT EXISTS address VARCHAR(512)",
        "ALTER TABLE team_users ADD COLUMN IF NOT EXISTS emergency_contact_name VARCHAR(128)",
        "ALTER TABLE team_users ADD COLUMN IF NOT EXISTS emergency_contact_phone VARCHAR(32)",
        "ALTER TABLE team_users ADD COLUMN IF NOT EXISTS avatar_url VARCHAR(512)",
        "ALTER TABLE team_users ADD COLUMN IF NOT EXISTS nickname VARCHAR(64)",
        "ALTER TABLE team_users ADD COLUMN IF NOT EXISTS linkedin VARCHAR(512)",
        "ALTER TABLE team_users DROP COLUMN IF EXISTS emergency_contact_phone",
        """CREATE TABLE IF NOT EXISTS workspace_shares (
            id SERIAL PRIMARY KEY,
            owner_username VARCHAR(64) NOT NULL,
            grantee_username VARCHAR(64) NOT NULL,
            granted_by VARCHAR(64) NOT NULL,
            created_at TIMESTAMPTZ DEFAULT now(),
            CONSTRAINT uq_workspace_share UNIQUE (owner_username, grantee_username)
        )""",
        "CREATE INDEX IF NOT EXISTS ix_workspace_shares_owner_username ON workspace_shares (owner_username)",
        "CREATE INDEX IF NOT EXISTS ix_workspace_shares_grantee_username ON workspace_shares (grantee_username)",
        "CREATE INDEX IF NOT EXISTS ix_team_messages_author_username ON team_messages (author_username)",
        "CREATE INDEX IF NOT EXISTS ix_team_messages_created_at ON team_messages (created_at)",
        "CREATE INDEX IF NOT EXISTS ix_team_message_attachments_message_id ON team_message_attachments (message_id)",
        "ALTER TABLE team_messages ADD COLUMN IF NOT EXISTS conversation_id INTEGER REFERENCES message_conversations(id) ON DELETE CASCADE",
        "CREATE INDEX IF NOT EXISTS ix_team_messages_conversation_id ON team_messages (conversation_id)",
        "ALTER TABLE message_conversation_members ADD COLUMN IF NOT EXISTS last_read_message_id INTEGER",
    ]
    async with engine.begin() as conn:
        for s in stmts:
            await conn.execute(text(s))


async def init_db() -> None:
    from app.models import audit, business, inquiry, outreach, pure_finance_application, team, calendar_event, team_message, training_progress, user_session  # noqa: F401
    from app.core.team_users import ensure_admin_account, seed_team_users_if_empty

    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)
    await migrate_schema()
    from app.services.user_profile import migrate_avatar_files_from_legacy
    from app.services.team_messages import migrate_message_files_from_legacy

    from app.core.paths import ensure_persisted_data_dirs

    ensure_persisted_data_dirs()
    migrate_avatar_files_from_legacy()
    migrate_message_files_from_legacy()
    async with SessionLocal() as session:
        await seed_team_users_if_empty(session)
        await ensure_admin_account(session)
        await session.commit()
    await purge_demo_leads()
