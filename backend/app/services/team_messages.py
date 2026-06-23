"""Team messaging storage and serialization."""

from __future__ import annotations

import re
import shutil
import uuid
from pathlib import Path
from datetime import datetime, timezone

from sqlalchemy import delete, desc, func, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.core.config import settings
from app.core.paths import messages_data_dir, project_root
from app.models.team import TeamUser
from app.models.team_message import (
    MessageConversation,
    MessageConversationMember,
    TeamMessage,
    TeamMessageAttachment,
)
from app.schemas.messages import (
    ConversationMemberOut,
    ConversationOut,
    ConversationSummaryOut,
    MessageAttachmentOut,
    MessageAuthorOut,
    MessageOut,
    ParticipantOut,
)
from app.services.user_profile import effective_avatar_url

_ALLOWED_TYPES = {
    "application/pdf",
    "image/jpeg",
    "image/png",
    "image/webp",
    "image/gif",
    "text/plain",
    "application/msword",
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    "application/vnd.ms-excel",
    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    "application/vnd.openxmlformats-officedocument.presentationml.presentation",
    "application/zip",
    "application/x-zip-compressed",
}
_EXT = {
    "application/pdf": ".pdf",
    "image/jpeg": ".jpg",
    "image/png": ".png",
    "image/webp": ".webp",
    "image/gif": ".gif",
    "text/plain": ".txt",
    "application/msword": ".doc",
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document": ".docx",
    "application/vnd.ms-excel": ".xls",
    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": ".xlsx",
    "application/vnd.openxmlformats-officedocument.presentationml.presentation": ".pptx",
    "application/zip": ".zip",
    "application/x-zip-compressed": ".zip",
}


def attachments_dir():
    return messages_data_dir()


def migrate_message_files_from_legacy() -> int:
    legacy = project_root() / "app" / "data" / "messages"
    target = attachments_dir()
    if legacy.resolve() == target.resolve() or not legacy.is_dir():
        return 0
    moved = 0
    for child in legacy.iterdir():
        if child.name == ".gitkeep":
            continue
        dest = target / child.name
        if child.is_dir():
            if dest.exists():
                for f in child.rglob("*"):
                    if f.is_file():
                        rel = f.relative_to(child)
                        out = dest / rel
                        out.parent.mkdir(parents=True, exist_ok=True)
                        if not out.exists():
                            f.replace(out)
                            moved += 1
            else:
                child.replace(dest)
                moved += 1
        elif child.is_file():
            if not dest.exists():
                child.replace(dest)
                moved += 1
            else:
                child.unlink(missing_ok=True)
    return moved


def _safe_filename(name: str) -> str:
    base = Path(name).name
    cleaned = re.sub(r"[^A-Za-z0-9._-]+", "_", base).strip("._")
    return cleaned[:200] or "file"


def participant_out(row: TeamUser) -> ParticipantOut:
    return ParticipantOut(
        username=row.username,
        nickname=row.nickname,
        display_name=row.display_name,
        avatar_url=effective_avatar_url(row.username, row.avatar_url),
        role=row.role,
    )


def author_out(row: TeamUser) -> MessageAuthorOut:
    p = participant_out(row)
    return MessageAuthorOut(**p.model_dump())


def attachment_url(attachment_id: int) -> str:
    return f"/api/v1/messages/attachments/{attachment_id}"


def display_name_for(row: TeamUser) -> str:
    return (row.nickname or row.display_name or row.username).strip() or row.username


def conversation_title(conv: MessageConversation, viewer: str, users: dict[str, TeamUser]) -> str:
    if conv.kind == "group":
        if conv.name:
            return conv.name
        names = [display_name_for(users[u.username]) for u in conv.members if u.username in users]
        return ", ".join(names[:4]) + ("…" if len(names) > 4 else "")
    others = [m.username for m in conv.members if m.username != viewer]
    if len(others) == 1 and others[0] in users:
        return display_name_for(users[others[0]])
    if others:
        return others[0]
    return "Direct message"


def message_out(msg: TeamMessage, authors: dict[str, TeamUser]) -> MessageOut:
    author = authors.get(msg.author_username)
    author_data = author_out(author) if author else MessageAuthorOut(username=msg.author_username, role="user")
    return MessageOut(
        id=msg.id,
        conversation_id=msg.conversation_id,
        body=msg.body,
        created_at=msg.created_at,
        author=author_data,
        attachments=[
            MessageAttachmentOut(
                id=a.id,
                filename=a.original_filename,
                content_type=a.content_type,
                size_bytes=a.size_bytes,
                url=attachment_url(a.id),
            )
            for a in msg.attachments
        ],
    )


async def load_authors(db: AsyncSession, usernames: set[str]) -> dict[str, TeamUser]:
    if not usernames:
        return {}
    rows = (await db.execute(select(TeamUser).where(TeamUser.username.in_(usernames)))).scalars().all()
    return {r.username: r for r in rows}


async def load_active_users(db: AsyncSession) -> list[TeamUser]:
    rows = (
        await db.execute(select(TeamUser).where(TeamUser.is_active.is_(True)).order_by(TeamUser.username))
    ).scalars().all()
    return list(rows)


def direct_key(a: str, b: str) -> str:
    pair = sorted([a.strip(), b.strip()])
    return f"{pair[0]}|{pair[1]}"


async def assert_member(db: AsyncSession, conversation_id: int, username: str) -> MessageConversation:
    conv = await db.get(
        MessageConversation,
        conversation_id,
        options=[selectinload(MessageConversation.members)],
    )
    if not conv:
        raise LookupError("Conversation not found")
    if not any(m.username == username for m in conv.members):
        raise PermissionError("Not a member of this conversation")
    return conv


async def find_direct_conversation(db: AsyncSession, user_a: str, user_b: str) -> MessageConversation | None:
    key = direct_key(user_a, user_b)
    return (
        await db.execute(
            select(MessageConversation)
            .where(MessageConversation.kind == "direct", MessageConversation.direct_key == key)
            .options(selectinload(MessageConversation.members))
        )
    ).scalar_one_or_none()


async def create_conversation(
    db: AsyncSession,
    *,
    creator: str,
    kind: str,
    name: str | None,
    member_usernames: list[str],
) -> MessageConversation:
    active = {u.username for u in await load_active_users(db)}
    members = {creator}
    for raw in member_usernames:
        if raw == creator:
            continue
        if raw not in active:
            raise ValueError(f"User not found: {raw}")
        members.add(raw)

    if kind == "direct":
        if len(members) != 2:
            raise ValueError("Direct messages require exactly one other participant")
        other = next(u for u in members if u != creator)
        existing = await find_direct_conversation(db, creator, other)
        if existing:
            return existing
        conv = MessageConversation(
            kind="direct",
            name=None,
            direct_key=direct_key(creator, other),
            created_by=creator,
        )
    else:
        if len(members) < 2:
            raise ValueError("Group chats need at least two participants")
        title = (name or "").strip()
        if not title:
            raise ValueError("Enter a name for the group conference")
        conv = MessageConversation(kind="group", name=title, direct_key=None, created_by=creator)

    db.add(conv)
    await db.flush()
    for username in sorted(members):
        db.add(MessageConversationMember(conversation_id=conv.id, username=username))
    await db.flush()
    await db.refresh(conv, attribute_names=["members"])
    return conv


async def list_user_conversations(db: AsyncSession, username: str) -> list[MessageConversation]:
    conv_ids = (
        await db.execute(
            select(MessageConversationMember.conversation_id).where(
                MessageConversationMember.username == username
            )
        )
    ).scalars().all()
    if not conv_ids:
        return []
    rows = (
        await db.execute(
            select(MessageConversation)
            .where(MessageConversation.id.in_(conv_ids))
            .options(selectinload(MessageConversation.members))
            .order_by(desc(MessageConversation.updated_at))
        )
    ).scalars().all()
    return list(rows)


async def latest_message(db: AsyncSession, conversation_id: int) -> TeamMessage | None:
    return (
        await db.execute(
            select(TeamMessage)
            .where(TeamMessage.conversation_id == conversation_id)
            .options(selectinload(TeamMessage.attachments))
            .order_by(desc(TeamMessage.id))
            .limit(1)
        )
    ).scalar_one_or_none()


async def conversation_summary(
    db: AsyncSession,
    conv: MessageConversation,
    viewer: str,
    users: dict[str, TeamUser],
) -> ConversationSummaryOut:
    last = await latest_message(db, conv.id)
    last_out = message_out(last, users) if last else None
    member_outs = [
        ConversationMemberOut(**participant_out(users[m.username]).model_dump())
        for m in conv.members
        if m.username in users
    ]
    membership = next((m for m in conv.members if m.username == viewer), None)
    unread = await count_unread_in_conversation(
        db, conv.id, viewer, membership.last_read_message_id if membership else None
    )
    return ConversationSummaryOut(
        id=conv.id,
        kind=conv.kind,
        name=conv.name,
        title=conversation_title(conv, viewer, users),
        members=member_outs,
        last_message=last_out,
        updated_at=conv.updated_at,
        unread_count=unread,
    )


async def fetch_conversation_messages(
    db: AsyncSession,
    conversation_id: int,
    *,
    after_id: int = 0,
    limit: int = 80,
) -> list[TeamMessage]:
    if after_id > 0:
        q = (
            select(TeamMessage)
            .where(TeamMessage.conversation_id == conversation_id, TeamMessage.id > after_id)
            .options(selectinload(TeamMessage.attachments))
            .order_by(TeamMessage.id.asc())
            .limit(min(limit, 200))
        )
        return list((await db.execute(q)).scalars().all())

    q = (
        select(TeamMessage)
        .where(TeamMessage.conversation_id == conversation_id)
        .options(selectinload(TeamMessage.attachments))
        .order_by(TeamMessage.id.desc())
        .limit(min(limit, 200))
    )
    rows = list((await db.execute(q)).scalars().all())
    rows.reverse()
    return rows


async def touch_conversation(db: AsyncSession, conversation_id: int) -> None:
    conv = await db.get(MessageConversation, conversation_id)
    if conv:
        conv.updated_at = datetime.now(timezone.utc)
        db.add(conv)


def _sniff_image_mime(data: bytes) -> str | None:
    if data.startswith(b"\xff\xd8\xff"):
        return "image/jpeg"
    if data.startswith(b"\x89PNG\r\n\x1a\n"):
        return "image/png"
    if data[:6] in (b"GIF87a", b"GIF89a"):
        return "image/gif"
    if len(data) >= 12 and data[:4] == b"RIFF" and data[8:12] == b"WEBP":
        return "image/webp"
    if data.startswith(b"\x00\x00\x00") and len(data) >= 12 and data[4:8] == b"ftyp":
        return "image/heic"
    if data.startswith(b"BM"):
        return "image/bmp"
    if data.startswith(b"II*\x00") or data.startswith(b"MM\x00*"):
        return "image/tiff"
    return None


def normalize_upload_type(content_type: str, filename: str, data: bytes) -> str:
    import mimetypes

    ct = (content_type or "").split(";")[0].strip().lower()
    if ct in ("application/octet-stream", "binary/octet-stream", ""):
        guess, _ = mimetypes.guess_type(filename)
        if guess:
            ct = guess.lower()
    sniffed = _sniff_image_mime(data)
    if sniffed:
        ct = sniffed
    return ct


def is_allowed_upload(ct: str) -> bool:
    return ct in _ALLOWED_TYPES or ct.startswith("image/")


def extension_for_upload(ct: str, filename: str) -> str:
    import mimetypes

    if ct in _EXT:
        return _EXT[ct]
    if ct.startswith("image/"):
        ext = mimetypes.guess_extension(ct) or Path(_safe_filename(filename)).suffix
        return ext if ext else ".img"
    return Path(_safe_filename(filename)).suffix or ".bin"


def validate_upload(content_type: str, size: int, *, filename: str = "", data: bytes = b"") -> str:
    ct = normalize_upload_type(content_type, filename, data)
    if not is_allowed_upload(ct):
        raise ValueError("File type not allowed. Use any image, PDF, Office docs, ZIP, or plain text.")
    if size <= 0:
        raise ValueError("Empty file")
    if size > settings.team_message_max_attachment_bytes:
        mb = settings.team_message_max_attachment_bytes // (1024 * 1024)
        raise ValueError(f"Each file must be {mb} MB or smaller")
    return ct


def store_attachment_file(message_id: int, data: bytes, content_type: str, original: str) -> tuple[str, str]:
    ct = validate_upload(content_type, len(data), filename=original, data=data)
    ext = extension_for_upload(ct, original)
    stored = f"{uuid.uuid4().hex}{ext}"
    folder = attachments_dir() / str(message_id)
    folder.mkdir(parents=True, exist_ok=True)
    dest = folder / stored
    dest.write_bytes(data)
    return stored, ct


def resolve_attachment_path(attachment: TeamMessageAttachment):
    folder = attachments_dir() / str(attachment.message_id)
    path = (folder / attachment.stored_name).resolve()
    if not str(path).startswith(str(folder.resolve())):
        return None
    return path if path.is_file() else None



async def get_membership(
    db: AsyncSession, conversation_id: int, username: str
) -> MessageConversationMember | None:
    return (
        await db.execute(
            select(MessageConversationMember).where(
                MessageConversationMember.conversation_id == conversation_id,
                MessageConversationMember.username == username,
            )
        )
    ).scalar_one_or_none()


async def count_unread_in_conversation(
    db: AsyncSession,
    conversation_id: int,
    viewer: str,
    last_read_message_id: int | None,
) -> int:
    q = select(func.count(TeamMessage.id)).where(
        TeamMessage.conversation_id == conversation_id,
        TeamMessage.author_username != viewer,
    )
    if last_read_message_id:
        q = q.where(TeamMessage.id > last_read_message_id)
    return int((await db.execute(q)).scalar_one() or 0)


async def total_unread(db: AsyncSession, username: str) -> int:
    memberships = (
        await db.execute(
            select(MessageConversationMember).where(MessageConversationMember.username == username)
        )
    ).scalars().all()
    total = 0
    for m in memberships:
        total += await count_unread_in_conversation(db, m.conversation_id, username, m.last_read_message_id)
    return total


async def mark_conversation_read(
    db: AsyncSession,
    conversation_id: int,
    username: str,
    message_id: int | None = None,
) -> int:
    membership = await get_membership(db, conversation_id, username)
    if not membership:
        raise PermissionError("Not a member")
    if message_id is None:
        latest = await db.scalar(
            select(func.max(TeamMessage.id)).where(TeamMessage.conversation_id == conversation_id)
        )
        message_id = latest or membership.last_read_message_id or 0
    if message_id and (membership.last_read_message_id or 0) < message_id:
        membership.last_read_message_id = message_id
        db.add(membership)
    return membership.last_read_message_id or 0




def remove_message_files(message_id: int) -> None:
    folder = attachments_dir() / str(message_id)
    if folder.is_dir():
        shutil.rmtree(folder, ignore_errors=True)


async def delete_team_message(db: AsyncSession, message_id: int, username: str) -> int:
    msg = await db.get(
        TeamMessage,
        message_id,
        options=[selectinload(TeamMessage.attachments)],
    )
    if not msg or msg.conversation_id is None:
        raise LookupError("Message not found")
    await assert_member(db, msg.conversation_id, username)
    viewer = await db.get(TeamUser, username)
    if msg.author_username != username and (not viewer or viewer.role != "admin"):
        raise PermissionError("Cannot delete this message")
    conversation_id = msg.conversation_id
    remove_message_files(msg.id)
    await db.delete(msg)
    await touch_conversation(db, conversation_id)
    return conversation_id


async def clear_conversation_history(db: AsyncSession, conversation_id: int, username: str) -> int:
    await assert_member(db, conversation_id, username)
    message_ids = (
        await db.execute(
            select(TeamMessage.id).where(TeamMessage.conversation_id == conversation_id)
        )
    ).scalars().all()
    for mid in message_ids:
        remove_message_files(mid)
    if message_ids:
        await db.execute(delete(TeamMessage).where(TeamMessage.conversation_id == conversation_id))
    memberships = (
        await db.execute(
            select(MessageConversationMember).where(
                MessageConversationMember.conversation_id == conversation_id
            )
        )
    ).scalars().all()
    for membership in memberships:
        membership.last_read_message_id = None
        db.add(membership)
    await touch_conversation(db, conversation_id)
    return len(message_ids)


async def delete_conversation(db: AsyncSession, conversation_id: int, username: str) -> int:
    conv = await assert_member(db, conversation_id, username)
    message_ids = (
        await db.execute(
            select(TeamMessage.id).where(TeamMessage.conversation_id == conversation_id)
        )
    ).scalars().all()
    for mid in message_ids:
        remove_message_files(mid)
    await db.delete(conv)
    return len(message_ids)


async def attachment_conversation_id(db: AsyncSession, attachment: TeamMessageAttachment) -> int | None:
    msg = await db.get(TeamMessage, attachment.message_id)
    return msg.conversation_id if msg else None
