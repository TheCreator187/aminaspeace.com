from pydantic import BaseModel, Field


class UserProfileFields(BaseModel):
    nickname: str | None = None
    display_name: str | None = None
    email: str | None = None
    phone: str | None = None
    address: str | None = None
    emergency_contact_name: str | None = None
    linkedin: str | None = None
    avatar_url: str | None = None


class UserProfileOut(UserProfileFields):
    username: str
    role: str

    model_config = {"from_attributes": True}


class UserProfileUpdate(BaseModel):
    nickname: str | None = Field(default=None, max_length=64)
    display_name: str | None = Field(default=None, max_length=128)
    email: str | None = Field(default=None, max_length=256)
    phone: str | None = Field(default=None, max_length=32)
    address: str | None = Field(default=None, max_length=512)
    emergency_contact_name: str | None = Field(default=None, max_length=128)
    linkedin: str | None = Field(default=None, max_length=512)
