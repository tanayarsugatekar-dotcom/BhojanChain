from datetime import datetime
from typing import Literal, Optional

from pydantic import BaseModel, Field, field_validator

OrgKind = Literal["MARKET_VENDOR", "WEDDING_VENUE", "RESTAURANT", "NGO", "INDIVIDUAL"]
DONOR_KINDS = {"MARKET_VENDOR", "WEDDING_VENUE", "RESTAURANT"}
Unit = Literal["kg", "litres", "plates", "pieces"]


class OrgCreate(BaseModel):
    name: str = Field(min_length=2, max_length=80)
    kind: OrgKind
    phone: str = Field(min_length=10, max_length=20)
    password: str = Field(min_length=6, max_length=72)
    area: str = Field(min_length=2, max_length=60)  # one of the Belagavi areas
    address: str = Field(default="", max_length=200)  # street / shop / landmark
    pincode: Optional[str] = Field(default=None, min_length=6, max_length=6, pattern=r"[1-9]\d{5}")
    lat: Optional[float] = Field(default=None, ge=-90, le=90)  # optional location coordinate
    lng: Optional[float] = Field(default=None, ge=-180, le=180)

    @field_validator("password")
    @classmethod
    def validate_password_strength(cls, value: str) -> str:
        return validate_password_strength(value)


class ListingCreate(BaseModel):
    item_key: str
    title: Optional[str] = Field(default=None, max_length=80)
    description: str = Field(default="", max_length=300)
    quantity: float = Field(gt=0, le=100000)
    unit: Unit = "kg"
    price_per_unit: float = Field(default=0, ge=0, le=100000)  # 0 = free
    market_price_per_unit: Optional[float] = Field(default=None, ge=0, le=100000)
    storage: Literal["ROOM", "COLD"] = "ROOM"
    prepared_at: Optional[datetime] = None  # when cooked / bought; defaults to now
    safe_hours_override: Optional[float] = Field(default=None, gt=0)  # may only shorten
    is_veg: Optional[bool] = None  # defaults to the catalog value
    address: Optional[str] = Field(default=None, max_length=200)
    lat: Optional[float] = Field(default=None, ge=-90, le=90)
    lng: Optional[float] = Field(default=None, ge=-180, le=180)
    image_id: Optional[str] = Field(default=None, min_length=8, max_length=64)
    packaging_intact: bool = False
    clean_handling: bool = False
    no_visible_spoilage: bool = False
    temperature_c: Optional[float] = Field(default=None, ge=-50, le=100)


class OrgProfileUpdate(BaseModel):
    area: str = Field(min_length=2, max_length=60)
    address: str = Field(default="", max_length=200)
    pincode: Optional[str] = Field(default=None, min_length=6, max_length=6, pattern=r"[1-9]\d{5}")
    lat: float = Field(ge=-90, le=90)
    lng: float = Field(ge=-180, le=180)


class RoutePlanRequest(BaseModel):
    listing_ids: list[str] = Field(min_length=1, max_length=8)

    @field_validator("listing_ids")
    @classmethod
    def unique_listing_ids(cls, values):
        if len(set(values)) != len(values):
            raise ValueError("Select each listing only once.")
        return values


class ClaimCreate(BaseModel):
    quantity: float = Field(gt=0)


class RatingCreate(BaseModel):
    food_condition: Optional[int] = Field(default=None, ge=1, le=5)
    listing_accuracy: Optional[int] = Field(default=None, ge=1, le=5)
    coordination: int = Field(ge=1, le=5)
    comment: str = Field(default="", max_length=500)


class ReportCreate(BaseModel):
    subject_type: Literal["LISTING", "RATING"]
    subject_id: str = Field(min_length=8, max_length=64)
    reason: Literal["SAFETY_CONCERN", "INACCURATE", "ABUSIVE", "OTHER"]
    details: str = Field(default="", max_length=500)


class LoginRequest(BaseModel):
    phone: str = Field(min_length=10, max_length=20)
    password: str = Field(min_length=1, max_length=72)


class AdminLoginRequest(BaseModel):
    username: str = Field(min_length=1, max_length=80)
    password: str = Field(min_length=1, max_length=72)


class PasswordChangeRequest(BaseModel):
    current_password: str = Field(min_length=1, max_length=72)
    new_password: str = Field(min_length=8, max_length=72)

    @field_validator("new_password")
    @classmethod
    def validate_new_password_strength(cls, value: str) -> str:
        return validate_password_strength(value)


def validate_password_strength(value: str) -> str:
    if not any(char.isupper() for char in value):
        raise ValueError("Password must include an uppercase letter.")
    if not any(char.islower() for char in value):
        raise ValueError("Password must include a lowercase letter.")
    if not any(char.isdigit() for char in value):
        raise ValueError("Password must include a number.")
    if not any(not char.isalnum() and not char.isspace() for char in value):
        raise ValueError("Password must include a symbol.")
    return value
