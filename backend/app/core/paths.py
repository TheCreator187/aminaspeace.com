"""Resolve persisted data directories (avatars, message attachments)."""

from pathlib import Path

from app.core.config import settings


def project_root() -> Path:
    """Repository/backend root: /app in Docker, backend/ when running locally."""
    return Path(__file__).resolve().parent.parent.parent


def resolve_data_dir(setting: str) -> Path:
    configured = Path(setting)
    path = configured if configured.is_absolute() else project_root() / configured
    path.mkdir(parents=True, exist_ok=True)
    return path


def avatars_data_dir() -> Path:
    return resolve_data_dir(settings.team_avatars_dir)


def messages_data_dir() -> Path:
    return resolve_data_dir(settings.team_messages_dir)


def ensure_persisted_data_dirs() -> None:
    """Create host-mounted storage folders for avatars and message attachments."""
    for resolver in (avatars_data_dir, messages_data_dir):
        folder = resolver()
        keep = folder / ".gitkeep"
        if not keep.is_file():
            keep.touch()
