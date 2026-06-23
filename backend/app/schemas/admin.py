from pydantic import BaseModel, Field


class UserOut(BaseModel):
    username: str
    role: str
    is_active: bool
    nickname: str | None = None
    display_name: str | None = None
    email: str | None = None
    phone: str | None = None
    address: str | None = None
    emergency_contact_name: str | None = None
    linkedin: str | None = None
    avatar_url: str | None = None

    model_config = {"from_attributes": True}


class CreateUserRequest(BaseModel):
    username: str = Field(min_length=2, max_length=64)
    password: str = Field(min_length=6, max_length=128)
    role: str = Field(default="user", pattern="^(admin|user)$")


class UpdateUserRequest(BaseModel):
    password: str | None = Field(default=None, min_length=6, max_length=128)
    role: str | None = Field(default=None, pattern="^(admin|user)$")
    is_active: bool | None = None
    nickname: str | None = Field(default=None, max_length=64)
    display_name: str | None = Field(default=None, max_length=128)
    email: str | None = Field(default=None, max_length=256)
    phone: str | None = Field(default=None, max_length=32)
    address: str | None = Field(default=None, max_length=512)
    emergency_contact_name: str | None = Field(default=None, max_length=128)
    linkedin: str | None = Field(default=None, max_length=512)


class WorkspaceShareOut(BaseModel):
    id: int
    owner_username: str
    grantee_username: str
    granted_by: str

    model_config = {"from_attributes": True}


class CreateShareRequest(BaseModel):
    owner_username: str = Field(min_length=2, max_length=64)
    grantee_username: str = Field(min_length=2, max_length=64)
