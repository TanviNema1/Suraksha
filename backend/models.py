"""SQLAlchemy ORM models for Suraksha."""

from __future__ import annotations

from datetime import datetime, timezone
from sqlalchemy import Boolean, Column, DateTime, Float, ForeignKey, Integer, String, Text
from sqlalchemy.orm import relationship

from database import Base


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


class Owner(Base):
    __tablename__ = "owners"

    id = Column(Integer, primary_key=True, index=True)
    email = Column(String(255), unique=True, nullable=False, index=True)
    name = Column(String(120), nullable=False)
    password_hash = Column(String(255), nullable=False)
    created_at = Column(DateTime(timezone=True), default=utcnow)


class Device(Base):
    __tablename__ = "devices"

    id = Column(Integer, primary_key=True, index=True)
    device_id = Column(String(64), unique=True, nullable=False, index=True)
    location_name = Column(String(200), nullable=False)
    api_key = Column(String(128), unique=True, nullable=False, index=True)
    status = Column(String(32), default="offline", nullable=False)  # online | offline
    battery_pct = Column(Integer, default=100)
    network = Column(String(16), default="wifi")  # wifi | gsm
    pir_active = Column(Boolean, default=False)
    vibration_active = Column(Boolean, default=False)
    last_heartbeat = Column(DateTime(timezone=True), nullable=True)
    created_at = Column(DateTime(timezone=True), default=utcnow)

    events = relationship("Event", back_populates="device", cascade="all, delete-orphan")


class Event(Base):
    __tablename__ = "events"

    id = Column(Integer, primary_key=True, index=True)
    device_id = Column(String(64), ForeignKey("devices.device_id"), nullable=False, index=True)
    event_type = Column(String(32), nullable=False, index=True)
    confidence = Column(Float, nullable=True)
    timestamp = Column(DateTime(timezone=True), nullable=False, index=True)
    snapshot_b64 = Column(Text, nullable=True)
    pir = Column(Boolean, default=False)
    vibration = Column(Boolean, default=False)
    battery_pct = Column(Integer, nullable=True)
    network = Column(String(16), nullable=True)

    acknowledged = Column(Boolean, default=False, index=True)
    acknowledged_by = Column(String(120), nullable=True)
    acknowledged_at = Column(DateTime(timezone=True), nullable=True)
    ack_note = Column(String(500), nullable=True)
    false_alarm = Column(Boolean, default=False)

    created_at = Column(DateTime(timezone=True), default=utcnow)

    device = relationship("Device", back_populates="events")


class EmergencyContact(Base):
    __tablename__ = "emergency_contacts"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String(120), nullable=False)
    role = Column(String(64), nullable=False)  # Warden | Security | Police | Other
    phone = Column(String(32), nullable=False)
    created_at = Column(DateTime(timezone=True), default=utcnow)


class AppSetting(Base):
    __tablename__ = "app_settings"

    id = Column(Integer, primary_key=True)
    snapshots_enabled = Column(Boolean, default=True, nullable=False)
    sound_enabled = Column(Boolean, default=True, nullable=False)
    push_enabled = Column(Boolean, default=True, nullable=False)
    quiet_hours_enabled = Column(Boolean, default=False, nullable=False)
    quiet_start = Column(String(5), default="23:00", nullable=False)  # HH:MM
    quiet_end = Column(String(5), default="06:00", nullable=False)    # HH:MM
