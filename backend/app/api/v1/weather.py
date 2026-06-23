from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Query

from app.core.security import require_team_user
from app.schemas.weather import WeatherOut
from app.services.weather import fetch_weather

router = APIRouter(prefix="/weather")


@router.get("", response_model=WeatherOut)
async def get_weather(
    _user: Annotated[str, Depends(require_team_user)],
    latitude: float | None = Query(default=None, ge=-90, le=90),
    longitude: float | None = Query(default=None, ge=-180, le=180),
    address: str | None = Query(default=None, max_length=512),
) -> WeatherOut:
    try:
        data = await fetch_weather(latitude=latitude, longitude=longitude, address=address)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    return WeatherOut.model_validate(data)
