"""Pydantic validation schemas for Suraksha API."""

from __future__ import annotations

from datetime import datetime
from typing import Literal, Optional
from pydantic import BaseModel, Field, field_validator

EventType = Literal[
    "MALE_ENTRY",
    "FEMALE_ENTRY",
    "TAMPER",
    "MOTION",
    "DEVICE_ONLINE",
    "DEVICE_OFFLINE",
]


class SensorState(BaseModel):
    pir: bool = False
    vibration: bool = False


class EventCreate(BaseModel):
    device_id: str = Field(..., min_length=2, max_length=64)
    event_type: Literal["MALE_ENTRY", "FEMALE_ENTRY", "TAMPER", "MOTION", "DEVICE_ONLINE"]
    confidence: float = Field(default=1.0, ge=0.0, le=1.0)
    timestamp: datetime
    snapshot_b64: Optional[str] = Field(default=None, max_length=280_000)
    sensor: SensorState = Field(default_factory=SensorState)
    battery_pct: int = Field(default=100, ge=0, le=100)
    network: Literal["wifi", "gsm"] = "wifi"

    @field_validator("snapshot_b64")
    @classmethod
    def validate_snapshot(cls, v: Optional[str]) -> Optional[str]:
        if v is None or v == "":
            return None
        if len(v) > 280_000:
            raise ValueError("Snapshot exceeds maximum allowed size (low-res only).")
        return v


class HeartbeatCreate(BaseModel):
    device_id: str = Field(..., min_length=2, max_length=64)
    battery_pct: int = Field(default=100, ge=0, le=100)
    network: Literal["wifi", "gsm"] = "wifi"
    sensor: SensorState = Field(default_factory=SensorState)


class AcknowledgeRequest(BaseModel):
    note: Optional[str] = Field(default="", max_length=500)
    false_alarm: bool = False


class LoginRequest(BaseModel):
    email: str = Field(..., min_length=3, max_length=255)
    password: str = Field(..., min_length=3, max_length=128)


class DeviceCreate(BaseModel):
    device_id: str = Field(..., min_length=2, max_length=64, pattern=r"^[A-Za-z0-9_-]+$")
    location_name: str = Field(..., min_length=2, max_length=200)


class ContactCreate(BaseModel):
    name: str = Field(..., min_length=2, max_length=120)
    role: str = Field(..., min_length=2, max_length=64)
    phone: str = Field(..., min_length=3, max_length=32)


class SettingsUpdate(BaseModel):
    snapshots_enabled: bool
    sound_enabled: bool
    push_enabled: bool
    quiet_hours_enabled: bool
    quiet_start: str = Field(..., pattern=r"^\d{2}:\d{2}$")
    quiet_end: str = Field(..., pattern=r"^\d{2}:\d{2}$")
