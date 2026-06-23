"""User profile helpers."""

from __future__ import annotations

from pathlib import Path

from app.core.paths import avatars_data_dir, project_root
from app.models.team import TeamUser
from app.schemas.profile import UserProfileOut


_AVATAR_EXTS = (".jpg", ".jpeg", ".png", ".webp", ".gif")


def avatar_file_path(username: str) -> Path | None:
    folder = avatars_dir()
    for ext in _AVATAR_EXTS:
        path = folder / f"{username}{ext}"
        if path.is_file():
            return path
    return None


def avatar_file_exists(username: str) -> bool:
    return avatar_file_path(username) is not None


def remove_avatar_files(username: str) -> None:
    folder = avatars_dir()
    for path in folder.glob(f"{username}.*"):
        if path.is_file():
            path.unlink(missing_ok=True)


def clear_all_avatar_files() -> int:
    folder = avatars_dir()
    removed = 0
    for path in folder.iterdir():
        if path.is_file() and path.name != ".gitkeep":
            path.unlink(missing_ok=True)
            removed += 1
    return removed


def effective_avatar_url(username: str, stored: str | None) -> str | None:
    if not stored:
        return None
    path = avatar_file_path(username)
    if not path:
        return None
    version = int(path.stat().st_mtime)
    return avatar_api_path(username, version)


def avatars_dir() -> Path:
    return avatars_data_dir()


def legacy_avatars_dir() -> Path:
    return project_root() / "app" / "data" / "avatars"


def migrate_avatar_files_from_legacy() -> int:
    """Move avatars saved to the wrong app/data path into the Docker volume path."""
    legacy = legacy_avatars_dir()
    target = avatars_dir()
    if legacy.resolve() == target.resolve() or not legacy.is_dir():
        return 0
    moved = 0
    for path in legacy.iterdir():
        if not path.is_file() or path.name == ".gitkeep":
            continue
        dest = target / path.name
        if dest.exists():
            path.unlink(missing_ok=True)
        else:
            path.replace(dest)
        moved += 1
    return moved


def profile_out(row: TeamUser) -> UserProfileOut:
    out = UserProfileOut.model_validate(row)
    return out.model_copy(update={"avatar_url": effective_avatar_url(row.username, row.avatar_url)})


def user_out_dict(row: TeamUser) -> dict:
    data = {
        "username": row.username,
        "role": row.role,
        "is_active": row.is_active,
        "nickname": row.nickname,
        "display_name": row.display_name,
        "email": row.email,
        "phone": row.phone,
        "address": row.address,
        "emergency_contact_name": row.emergency_contact_name,
        "linkedin": row.linkedin,
        "avatar_url": effective_avatar_url(row.username, row.avatar_url),
    }
    return data


def apply_profile_fields(row: TeamUser, data: dict) -> None:
    for key, value in data.items():
        if key == "avatar_url":
            continue
        if hasattr(row, key):
            setattr(row, key, (value.strip() if isinstance(value, str) else value) or None)


def avatar_api_path(username: str, version: int | None = None) -> str:
    base = f"/api/v1/profile/avatars/{username}"
    if version is not None:
        return f"{base}?v={version}"
    return base
