from pydantic import BaseModel, Field


class WeatherOut(BaseModel):
    location_label: str
    temperature_f: int
    apparent_f: int
    humidity: int
    wind_mph: int
    condition: str
    icon: str


class WeatherQuery(BaseModel):
    latitude: float | None = Field(default=None, ge=-90, le=90)
    longitude: float | None = Field(default=None, ge=-180, le=180)
    address: str | None = Field(default=None, max_length=512)
