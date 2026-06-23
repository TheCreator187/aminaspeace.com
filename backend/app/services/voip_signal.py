"""In-memory WebRTC signaling relay for team VoIP calls."""

from __future__ import annotations

import time
from threading import Lock

TTL_SECONDS = 180
_MAX_ROOM_MESSAGES = 200

_lock = Lock()
_rooms: dict[str, list[dict]] = {}


def _prune_room(room: str, now: float) -> None:
    msgs = _rooms.get(room, [])
    msgs = [m for m in msgs if now - m["at"] <= TTL_SECONDS]
    if len(msgs) > _MAX_ROOM_MESSAGES:
        msgs = msgs[-_MAX_ROOM_MESSAGES:]
    if msgs:
        _rooms[room] = msgs
    elif room in _rooms:
        del _rooms[room]


def publish(room: str, sender: str, kind: str, payload: dict) -> dict:
    now = time.time()
    msg = {"at": now, "sender": sender, "kind": kind, "payload": payload}
    with _lock:
        _rooms.setdefault(room, []).append(msg)
        _prune_room(room, now)
    return msg


def fetch(room: str, since: float = 0.0) -> list[dict]:
    now = time.time()
    with _lock:
        _prune_room(room, now)
        msgs = _rooms.get(room, [])
        return [m for m in msgs if m["at"] > since]
