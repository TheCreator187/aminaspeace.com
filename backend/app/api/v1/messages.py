from typing import Annotated

from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile, status
from fastapi.responses import FileResponse
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.core.security import require_team_user
from app.models.audit import AuditLog
from app.models.team_message import TeamMessage, TeamMessageAttachment
from app.schemas.messages import (
    ConversationListOut,
    ConversationMemberOut,
    ConversationOut,
    CreateConversationIn,
    MarkReadIn,
    MessageListOut,
    MessageOut,
    ParticipantOut,
    UnreadCountOut,
)
from app.services.team_messages import (
    assert_member,
    attachment_conversation_id,
    conversation_summary,
    conversation_title,
    clear_conversation_history,
    create_conversation,
    delete_conversation,
    delete_team_message,
    fetch_conversation_messages,
    load_active_users,
    load_authors,
    mark_conversation_read,
    message_out,
    participant_out,
    resolve_attachment_path,
    store_attachment_file,
    list_user_conversations,
    touch_conversation,
    total_unread,
    validate_upload,
)

router = APIRouter(prefix="/messages")

_MAX_FILES = 5


@router.get("/participants", response_model=list[ParticipantOut])
async def list_participants(
    db: Annotated[AsyncSession, Depends(get_db)],
    user: Annotated[str, Depends(require_team_user)],
) -> list[ParticipantOut]:
    rows = await load_active_users(db)
    return [participant_out(r) for r in rows if r.username != user]




@router.get("/unread-count", response_model=UnreadCountOut)
async def unread_count(
    db: Annotated[AsyncSession, Depends(get_db)],
    user: Annotated[str, Depends(require_team_user)],
) -> UnreadCountOut:
    return UnreadCountOut(total=await total_unread(db, user))


@router.post("/conversations/{conversation_id}/read")
async def mark_read(
    conversation_id: int,
    body: MarkReadIn,
    db: Annotated[AsyncSession, Depends(get_db)],
    user: Annotated[str, Depends(require_team_user)],
) -> dict:
    try:
        await assert_member(db, conversation_id, user)
        up_to = await mark_conversation_read(db, conversation_id, user, body.message_id)
    except LookupError:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Conversation not found") from None
    except PermissionError:
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Not a member of this conversation") from None
    await db.commit()
    return {"status": "ok", "last_read_message_id": up_to}


@router.get("/conversations", response_model=ConversationListOut)
async def list_conversations(
    db: Annotated[AsyncSession, Depends(get_db)],
    user: Annotated[str, Depends(require_team_user)],
) -> ConversationListOut:
    convs = await list_user_conversations(db, user)
    usernames: set[str] = {user}
    for c in convs:
        usernames.update(m.username for m in c.members)
    users = await load_authors(db, usernames)
    summaries = [await conversation_summary(db, c, user, users) for c in convs]
    return ConversationListOut(conversations=summaries)


@router.post("/conversations", response_model=ConversationOut, status_code=status.HTTP_201_CREATED)
async def start_conversation(
    body: CreateConversationIn,
    db: Annotated[AsyncSession, Depends(get_db)],
    user: Annotated[str, Depends(require_team_user)],
) -> ConversationOut:
    try:
        conv = await create_conversation(
            db,
            creator=user,
            kind=body.kind,
            name=body.name,
            member_usernames=body.member_usernames,
        )
    except ValueError as exc:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, str(exc)) from exc

    db.add(
        AuditLog(
            action="conversation_created",
            entity_type="message_conversation",
            details={"id": conv.id, "kind": conv.kind, "by": user},
        )
    )
    await db.commit()
    await db.refresh(conv, attribute_names=["members"])

    users = await load_authors(db, {m.username for m in conv.members})
    members = [
        ConversationMemberOut(**participant_out(users[m.username]).model_dump())
        for m in conv.members
        if m.username in users
    ]
    return ConversationOut(
        id=conv.id,
        kind=conv.kind,
        name=conv.name,
        title=conversation_title(conv, user, users),
        members=members,
        created_at=conv.created_at,
        updated_at=conv.updated_at,
    )




@router.delete("/conversations/{conversation_id}")
async def remove_conversation(
    conversation_id: int,
    db: Annotated[AsyncSession, Depends(get_db)],
    user: Annotated[str, Depends(require_team_user)],
) -> dict:
    try:
        removed = await delete_conversation(db, conversation_id, user)
    except LookupError:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Conversation not found") from None
    except PermissionError:
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Not a member of this conversation") from None
    db.add(
        AuditLog(
            action="conversation_deleted",
            entity_type="message_conversation",
            details={"conversation_id": conversation_id, "messages_removed": removed, "by": user},
        )
    )
    await db.commit()
    return {"status": "ok", "conversation_id": conversation_id, "messages_removed": removed}

@router.get("/conversations/{conversation_id}/messages", response_model=MessageListOut)
async def list_conversation_messages(
    conversation_id: int,
    db: Annotated[AsyncSession, Depends(get_db)],
    user: Annotated[str, Depends(require_team_user)],
    after_id: int = 0,
    limit: int = 80,
) -> MessageListOut:
    try:
        await assert_member(db, conversation_id, user)
    except LookupError:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Conversation not found") from None
    except PermissionError:
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Not a member of this conversation") from None

    rows = await fetch_conversation_messages(db, conversation_id, after_id=after_id, limit=limit)
    authors = await load_authors(db, {m.author_username for m in rows})
    messages = [message_out(m, authors) for m in rows]
    latest = after_id or 0
    if rows:
        latest = max(m.id for m in rows)
    elif after_id == 0:
        latest = (
            await db.scalar(
                select(func.max(TeamMessage.id)).where(TeamMessage.conversation_id == conversation_id)
            )
            or 0
        )
    return MessageListOut(messages=messages, latest_id=latest)


@router.post("/conversations/{conversation_id}/messages", response_model=MessageOut, status_code=status.HTTP_201_CREATED)
async def post_conversation_message(
    conversation_id: int,
    db: Annotated[AsyncSession, Depends(get_db)],
    user: Annotated[str, Depends(require_team_user)],
    body: Annotated[str, Form()] = "",
    files: Annotated[list[UploadFile], File()] = [],
) -> MessageOut:
    try:
        await assert_member(db, conversation_id, user)
    except LookupError:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Conversation not found") from None
    except PermissionError:
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Not a member of this conversation") from None

    text = body.strip()
    uploads = [f for f in files if f.filename]
    if not text and not uploads:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Enter a message or attach a file")
    if len(uploads) > _MAX_FILES:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, f"At most {_MAX_FILES} files per message")

    msg = TeamMessage(conversation_id=conversation_id, author_username=user, body=text or None)
    db.add(msg)
    await db.flush()

    for upload in uploads:
        data = await upload.read()
        ct = upload.content_type or "application/octet-stream"
        try:
            stored, content_type = store_attachment_file(msg.id, data, ct, upload.filename or "file")
        except ValueError as exc:
            raise HTTPException(status.HTTP_400_BAD_REQUEST, str(exc)) from exc
        db.add(
            TeamMessageAttachment(
                message_id=msg.id,
                stored_name=stored,
                original_filename=upload.filename or "file",
                content_type=content_type,
                size_bytes=len(data),
            )
        )

    await touch_conversation(db, conversation_id)
    db.add(
        AuditLog(
            action="message_posted",
            entity_type="team_message",
            details={"id": msg.id, "conversation_id": conversation_id, "by": user},
        )
    )
    await db.commit()
    await db.refresh(msg, attribute_names=["attachments"])

    authors = await load_authors(db, {user})
    return message_out(msg, authors)


@router.get("/attachments/{attachment_id}")
async def download_attachment(
    attachment_id: int,
    db: Annotated[AsyncSession, Depends(get_db)],
    user: Annotated[str, Depends(require_team_user)],
):
    row = await db.get(TeamMessageAttachment, attachment_id)
    if not row:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Attachment not found")
    conv_id = await attachment_conversation_id(db, row)
    if conv_id is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Attachment not found")
    try:
        await assert_member(db, conv_id, user)
    except PermissionError:
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Not allowed") from None
    path = resolve_attachment_path(row)
    if not path:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "File missing")
    return FileResponse(path, media_type=row.content_type, filename=row.original_filename)


@router.delete("/{message_id}")
async def delete_message(
    message_id: int,
    db: Annotated[AsyncSession, Depends(get_db)],
    user: Annotated[str, Depends(require_team_user)],
) -> dict:
    try:
        conversation_id = await delete_team_message(db, message_id, user)
    except LookupError:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Message not found") from None
    except PermissionError:
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Not allowed to delete this message") from None
    db.add(
        AuditLog(
            action="message_deleted",
            entity_type="team_message",
            details={"id": message_id, "conversation_id": conversation_id, "by": user},
        )
    )
    await db.commit()
    return {"status": "ok", "deleted_id": message_id}


@router.delete("/conversations/{conversation_id}/messages")
async def clear_messages(
    conversation_id: int,
    db: Annotated[AsyncSession, Depends(get_db)],
    user: Annotated[str, Depends(require_team_user)],
) -> dict:
    try:
        removed = await clear_conversation_history(db, conversation_id, user)
    except LookupError:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Conversation not found") from None
    except PermissionError:
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Not a member of this conversation") from None
    db.add(
        AuditLog(
            action="conversation_history_cleared",
            entity_type="message_conversation",
            details={"conversation_id": conversation_id, "removed": removed, "by": user},
        )
    )
    await db.commit()
    return {"status": "ok", "removed": removed}

