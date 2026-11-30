"""Suraksha FastAPI Backend: REST API, WebSocket live push, and heartbeat monitor."""

from __future__ import annotations

import asyncio
import math
import secrets
from contextlib import asynccontextmanager
from datetime import datetime, timedelta, timezone
from typing import Any, Dict, List, Optional

from fastapi import (
    Depends,
    FastAPI,
    HTTPException,
    Query,
    WebSocket,
    WebSocketDisconnect,
    status,
)
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import desc, or_
from sqlalchemy.orm import Session

from auth import (
    create_access_token,
    decode_token,
    get_current_owner,
    verify_device_api_key,
    verify_password,
)
from config import HEARTBEAT_TIMEOUT_SECONDS
from database import Base, SessionLocal, engine, get_db
from models import AppSetting, Device, EmergencyContact, Event, Owner
from rate_limit import auth_rate_limiter, events_rate_limiter, heartbeat_rate_limiter
from schemas import (
    AcknowledgeRequest,
    ContactCreate,
    DeviceCreate,
    EventCreate,
    HeartbeatCreate,
    LoginRequest,
    SettingsUpdate,
)


def _as_utc(dt: Optional[datetime]) -> Optional[datetime]:
    if dt is None:
        return None
    return dt.replace(tzinfo=timezone.utc) if dt.tzinfo is None else dt.astimezone(timezone.utc)


def _serialize_device(d: Device) -> Dict[str, Any]:
    return {
        "id": d.id,
        "device_id": d.device_id,
        "location_name": d.location_name,
        "status": d.status,
        "battery_pct": d.battery_pct,
        "network": d.network,
        "pir_active": d.pir_active,
        "vibration_active": d.vibration_active,
        "last_heartbeat": _as_utc(d.last_heartbeat).isoformat() if d.last_heartbeat else None,
    }


def _serialize_event(e: Event, location_name: Optional[str] = None) -> Dict[str, Any]:
    loc = location_name or (e.device.location_name if e.device else e.device_id)
    return {
        "id": e.id,
        "device_id": e.device_id,
        "location_name": loc,
        "event_type": e.event_type,
        "confidence": e.confidence,
        "timestamp": _as_utc(e.timestamp).isoformat() if e.timestamp else None,
        "snapshot_b64": e.snapshot_b64,
        "sensor": {"pir": bool(e.pir), "vibration": bool(e.vibration)},
        "battery_pct": e.battery_pct,
        "network": e.network,
        "acknowledged": bool(e.acknowledged),
        "acknowledged_by": e.acknowledged_by,
        "acknowledged_at": _as_utc(e.acknowledged_at).isoformat() if e.acknowledged_at else None,
        "ack_note": e.ack_note,
        "false_alarm": bool(e.false_alarm),
    }


class ConnectionManager:
    def __init__(self) -> None:
        self.active: List[WebSocket] = []

    async def connect(self, ws: WebSocket) -> None:
        await ws.accept()
        self.active.append(ws)

    def disconnect(self, ws: WebSocket) -> None:
        if ws in self.active:
            self.active.remove(ws)

    async def broadcast(self, message: Dict[str, Any]) -> None:
        stale: List[WebSocket] = []
        for ws in list(self.active):
            try:
                await ws.send_json(message)
            except Exception:
                stale.append(ws)
        for ws in stale:
            self.disconnect(ws)


ws_manager = ConnectionManager()


async def _heartbeat_watchdog() -> None:
    """Checks every 10s for devices silent > 90s and raises DEVICE_OFFLINE alerts."""
    while True:
        await asyncio.sleep(10)
        db = SessionLocal()
        try:
            now = datetime.now(timezone.utc)
            online_devices = db.query(Device).filter(Device.status == "online").all()
            for dev in online_devices:
                last_hb = _as_utc(dev.last_heartbeat)
                if last_hb and (now - last_hb).total_seconds() > HEARTBEAT_TIMEOUT_SECONDS:
                    dev.status = "offline"
                    offline_ev = Event(
                        device_id=dev.device_id,
                        event_type="DEVICE_OFFLINE",
                        confidence=1.0,
                        timestamp=now,
                        pir=False,
                        vibration=False,
                        battery_pct=dev.battery_pct,
                        network=dev.network,
                        acknowledged=False,
                    )
                    db.add(offline_ev)
                    db.commit()
                    db.refresh(offline_ev)
                    db.refresh(dev)
                    await ws_manager.broadcast(
                        {
                            "type": "NEW_EVENT",
                            "event": _serialize_event(offline_ev, dev.location_name),
                            "device": _serialize_device(dev),
                        }
                    )
        except Exception:
            db.rollback()
        finally:
            db.close()


@asynccontextmanager
async def lifespan(_: FastAPI):
    Base.metadata.create_all(bind=engine)
    # Ensure singleton AppSetting row exists
    db = SessionLocal()
    try:
        if not db.query(AppSetting).first():
            db.add(AppSetting())
            db.commit()
    finally:
        db.close()

    task = asyncio.create_task(_heartbeat_watchdog())
    try:
        yield
    finally:
        task.cancel()


app = FastAPI(title="Suraksha Women's Safety API", version="1.0.0", lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/api/health")
def health() -> Dict[str, str]:
    return {"status": "ok"}


# -------------------- Auth --------------------


@app.post("/api/auth/login", dependencies=[Depends(auth_rate_limiter)])
def login(payload: LoginRequest, db: Session = Depends(get_db)) -> Dict[str, Any]:
    owner = db.query(Owner).filter(Owner.email == payload.email.strip().lower()).first()
    if not owner or not verify_password(payload.password, owner.password_hash):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid email or password",
        )
    token = create_access_token(owner)
    return {
        "access_token": token,
        "token_type": "bearer",
        "owner": {"id": owner.id, "email": owner.email, "name": owner.name},
    }


@app.get("/api/auth/me")
def me(owner: Owner = Depends(get_current_owner)) -> Dict[str, Any]:
    return {"id": owner.id, "email": owner.email, "name": owner.name}


# -------------------- Device Ingestion --------------------


@app.post("/api/events", dependencies=[Depends(events_rate_limiter)])
async def ingest_event(
    payload: EventCreate,
    device: Device = Depends(verify_device_api_key),
    db: Session = Depends(get_db),
) -> Dict[str, Any]:
    if payload.device_id != device.device_id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="API key does not match device_id",
        )

    settings = db.query(AppSetting).first()
    snapshots_allowed = settings.snapshots_enabled if settings else True
    snapshot_to_store = payload.snapshot_b64 if snapshots_allowed else None

    now = datetime.now(timezone.utc)
    device.status = "online"
    device.last_heartbeat = now
    device.battery_pct = payload.battery_pct
    device.network = payload.network
    device.pir_active = payload.sensor.pir
    device.vibration_active = payload.sensor.vibration

    ev = Event(
        device_id=device.device_id,
        event_type=payload.event_type,
        confidence=payload.confidence,
        timestamp=_as_utc(payload.timestamp) or now,
        snapshot_b64=snapshot_to_store,
        pir=payload.sensor.pir,
        vibration=payload.sensor.vibration,
        battery_pct=payload.battery_pct,
        network=payload.network,
        acknowledged=payload.event_type not in {"MALE_ENTRY", "TAMPER"},
    )
    db.add(ev)
    db.commit()
    db.refresh(ev)
    db.refresh(device)

    serialized_ev = _serialize_event(ev, device.location_name)
    serialized_dev = _serialize_device(device)

    await ws_manager.broadcast(
        {"type": "NEW_EVENT", "event": serialized_ev, "device": serialized_dev}
    )
    return {"status": "accepted", "event": serialized_ev}


@app.post("/api/heartbeat", dependencies=[Depends(heartbeat_rate_limiter)])
async def heartbeat(
    payload: HeartbeatCreate,
    device: Device = Depends(verify_device_api_key),
    db: Session = Depends(get_db),
) -> Dict[str, Any]:
    if payload.device_id != device.device_id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="API key does not match device_id",
        )

    was_offline = device.status == "offline"
    now = datetime.now(timezone.utc)
    device.status = "online"
    device.last_heartbeat = now
    device.battery_pct = payload.battery_pct
    device.network = payload.network
    device.pir_active = payload.sensor.pir
    device.vibration_active = payload.sensor.vibration

    online_ev = None
    if was_offline:
        online_ev = Event(
            device_id=device.device_id,
            event_type="DEVICE_ONLINE",
            confidence=1.0,
            timestamp=now,
            pir=payload.sensor.pir,
            vibration=payload.sensor.vibration,
            battery_pct=payload.battery_pct,
            network=payload.network,
            acknowledged=True,
        )
        db.add(online_ev)

    db.commit()
    db.refresh(device)
    serialized_dev = _serialize_device(device)

    if online_ev is not None:
        db.refresh(online_ev)
        await ws_manager.broadcast(
            {
                "type": "NEW_EVENT",
                "event": _serialize_event(online_ev, device.location_name),
                "device": serialized_dev,
            }
        )
    else:
        await ws_manager.broadcast({"type": "HEARTBEAT", "device": serialized_dev})

    return {"status": "ok", "device": serialized_dev}


# -------------------- Dashboard Queries --------------------


@app.get("/api/events")
def list_events(
    event_type: Optional[str] = Query(default=None),
    device_id: Optional[str] = Query(default=None),
    start_date: Optional[str] = Query(default=None),
    end_date: Optional[str] = Query(default=None),
    search: Optional[str] = Query(default=None),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, ge=1, le=100),
    _: Owner = Depends(get_current_owner),
    db: Session = Depends(get_db),
) -> Dict[str, Any]:
    q = db.query(Event).join(Device, Event.device_id == Device.device_id)

    if event_type and event_type != "ALL":
        q = q.filter(Event.event_type == event_type)
    if device_id and device_id != "ALL":
        q = q.filter(Event.device_id == device_id)
    if start_date:
        try:
            sd = datetime.fromisoformat(start_date).replace(tzinfo=timezone.utc)
            q = q.filter(Event.timestamp >= sd)
        except ValueError:
            pass
    if end_date:
        try:
            ed = datetime.fromisoformat(end_date).replace(
                hour=23, minute=59, second=59, tzinfo=timezone.utc
            )
            q = q.filter(Event.timestamp <= ed)
        except ValueError:
            pass
    if search:
        like = f"%{search.strip()}%"
        q = q.filter(
            or_(
                Event.event_type.ilike(like),
                Event.device_id.ilike(like),
                Event.ack_note.ilike(like),
                Device.location_name.ilike(like),
            )
        )

    total = q.count()
    items = (
        q.order_by(desc(Event.timestamp))
        .offset((page - 1) * page_size)
        .limit(page_size)
        .all()
    )
    return {
        "items": [_serialize_event(ev) for ev in items],
        "total": total,
        "page": page,
        "page_size": page_size,
        "total_pages": max(1, math.ceil(total / page_size)),
    }


@app.post("/api/events/{event_id}/acknowledge")
async def acknowledge_event(
    event_id: int,
    payload: AcknowledgeRequest,
    owner: Owner = Depends(get_current_owner),
    db: Session = Depends(get_db),
) -> Dict[str, Any]:
    ev = db.query(Event).filter(Event.id == event_id).first()
    if not ev:
        raise HTTPException(status_code=404, detail="Event not found")

    ev.acknowledged = True
    ev.acknowledged_by = owner.name
    ev.acknowledged_at = datetime.now(timezone.utc)
    ev.ack_note = (payload.note or "").strip()
    ev.false_alarm = bool(payload.false_alarm)
    db.commit()
    db.refresh(ev)

    serialized = _serialize_event(ev)
    await ws_manager.broadcast({"type": "EVENT_ACKNOWLEDGED", "event": serialized})
    return {"status": "acknowledged", "event": serialized}


@app.get("/api/stats")
def get_stats(
    _: Owner = Depends(get_current_owner),
    db: Session = Depends(get_db),
) -> Dict[str, Any]:
    now = datetime.now(timezone.utc)
    today_start = now.replace(hour=0, minute=0, second=0, microsecond=0)
    thirty_days_ago = today_start - timedelta(days=29)

    recent_events = db.query(Event).filter(Event.timestamp >= thirty_days_ago).all()

    total_today = 0
    male_today = 0
    female_today = 0
    tamper_today = 0

    hourly_counts = {h: {"hour": f"{h:02d}:00", "male": 0, "female": 0, "tamper": 0} for h in range(24)}
    daily_male: Dict[str, int] = {}
    for i in range(30):
        d_str = (thirty_days_ago + timedelta(days=i)).strftime("%Y-%m-%d")
        daily_male[d_str] = 0

    total_critical_alerts = 0
    false_alarms = 0

    for ev in recent_events:
        ts = _as_utc(ev.timestamp)
        if not ts:
            continue

        if ts >= today_start:
            if ev.event_type in {"MALE_ENTRY", "FEMALE_ENTRY"}:
                total_today += 1
            if ev.event_type == "MALE_ENTRY":
                male_today += 1
            elif ev.event_type == "FEMALE_ENTRY":
                female_today += 1
            elif ev.event_type == "TAMPER":
                tamper_today += 1

        h = ts.hour
        if ev.event_type == "MALE_ENTRY":
            hourly_counts[h]["male"] += 1
            day_key = ts.strftime("%Y-%m-%d")
            if day_key in daily_male:
                daily_male[day_key] += 1
        elif ev.event_type == "FEMALE_ENTRY":
            hourly_counts[h]["female"] += 1
        elif ev.event_type == "TAMPER":
            hourly_counts[h]["tamper"] += 1

        if ev.event_type in {"MALE_ENTRY", "TAMPER"}:
            total_critical_alerts += 1
            if ev.false_alarm:
                false_alarms += 1

    false_alarm_rate = (
        round((false_alarms / total_critical_alerts) * 100, 1)
        if total_critical_alerts > 0
        else 0.0
    )

    return {
        "today": {
            "total_entries": total_today,
            "male_alerts": male_today,
            "female_entries": female_today,
            "tamper_alerts": tamper_today,
        },
        "entries_by_hour": list(hourly_counts.values()),
        "male_alerts_30d": [
            {"date": d[5:], "full_date": d, "count": c} for d, c in daily_male.items()
        ],
        "false_alarm_rate": false_alarm_rate,
        "total_critical_alerts": total_critical_alerts,
        "false_alarms_count": false_alarms,
    }


# -------------------- Devices --------------------


@app.get("/api/devices")
def list_devices(
    _: Owner = Depends(get_current_owner),
    db: Session = Depends(get_db),
) -> List[Dict[str, Any]]:
    devices = db.query(Device).order_by(Device.id).all()
    return [
        {**_serialize_device(d), "api_key_masked": f"{d.api_key[:8]}...{d.api_key[-4:]}"}
        for d in devices
    ]


@app.post("/api/devices")
def add_device(
    payload: DeviceCreate,
    _: Owner = Depends(get_current_owner),
    db: Session = Depends(get_db),
) -> Dict[str, Any]:
    existing = db.query(Device).filter(Device.device_id == payload.device_id).first()
    if existing:
        raise HTTPException(status_code=400, detail="Device ID already exists")

    api_key = f"suraksha-{secrets.token_hex(16)}"
    dev = Device(
        device_id=payload.device_id,
        location_name=payload.location_name,
        api_key=api_key,
        status="offline",
    )
    db.add(dev)
    db.commit()
    db.refresh(dev)
    return {**_serialize_device(dev), "api_key": api_key}


@app.post("/api/devices/{device_id}/rotate-key")
def rotate_device_key(
    device_id: str,
    _: Owner = Depends(get_current_owner),
    db: Session = Depends(get_db),
) -> Dict[str, Any]:
    dev = db.query(Device).filter(Device.device_id == device_id).first()
    if not dev:
        raise HTTPException(status_code=404, detail="Device not found")
    new_key = f"suraksha-{secrets.token_hex(16)}"
    dev.api_key = new_key
    db.commit()
    return {"device_id": dev.device_id, "api_key": new_key}


# -------------------- Settings & Contacts --------------------


@app.get("/api/settings")
def get_settings(
    _: Owner = Depends(get_current_owner),
    db: Session = Depends(get_db),
) -> Dict[str, Any]:
    s = db.query(AppSetting).first()
    if not s:
        s = AppSetting()
        db.add(s)
        db.commit()
        db.refresh(s)
    return {
        "snapshots_enabled": s.snapshots_enabled,
        "sound_enabled": s.sound_enabled,
        "push_enabled": s.push_enabled,
        "quiet_hours_enabled": s.quiet_hours_enabled,
        "quiet_start": s.quiet_start,
        "quiet_end": s.quiet_end,
    }


@app.put("/api/settings")
def update_settings(
    payload: SettingsUpdate,
    _: Owner = Depends(get_current_owner),
    db: Session = Depends(get_db),
) -> Dict[str, Any]:
    s = db.query(AppSetting).first()
    if not s:
        s = AppSetting()
        db.add(s)
    s.snapshots_enabled = payload.snapshots_enabled
    s.sound_enabled = payload.sound_enabled
    s.push_enabled = payload.push_enabled
    s.quiet_hours_enabled = payload.quiet_hours_enabled
    s.quiet_start = payload.quiet_start
    s.quiet_end = payload.quiet_end
    db.commit()
    db.refresh(s)
    return {
        "snapshots_enabled": s.snapshots_enabled,
        "sound_enabled": s.sound_enabled,
        "push_enabled": s.push_enabled,
        "quiet_hours_enabled": s.quiet_hours_enabled,
        "quiet_start": s.quiet_start,
        "quiet_end": s.quiet_end,
    }


@app.get("/api/contacts")
def list_contacts(
    _: Owner = Depends(get_current_owner),
    db: Session = Depends(get_db),
) -> List[Dict[str, Any]]:
    contacts = db.query(EmergencyContact).order_by(EmergencyContact.id).all()
    return [
        {"id": c.id, "name": c.name, "role": c.role, "phone": c.phone}
        for c in contacts
    ]


@app.post("/api/contacts")
def create_contact(
    payload: ContactCreate,
    _: Owner = Depends(get_current_owner),
    db: Session = Depends(get_db),
) -> Dict[str, Any]:
    c = EmergencyContact(name=payload.name, role=payload.role, phone=payload.phone)
    db.add(c)
    db.commit()
    db.refresh(c)
    return {"id": c.id, "name": c.name, "role": c.role, "phone": c.phone}


@app.delete("/api/contacts/{contact_id}")
def delete_contact(
    contact_id: int,
    _: Owner = Depends(get_current_owner),
    db: Session = Depends(get_db),
) -> Dict[str, str]:
    c = db.query(EmergencyContact).filter(EmergencyContact.id == contact_id).first()
    if not c:
        raise HTTPException(status_code=404, detail="Contact not found")
    db.delete(c)
    db.commit()
    return {"status": "deleted"}


# -------------------- WebSocket Live Push --------------------


@app.websocket("/ws")
async def websocket_endpoint(ws: WebSocket, token: Optional[str] = Query(default=None)):
    if not token:
        await ws.close(code=1008)
        return
    try:
        decode_token(token)
    except HTTPException:
        await ws.close(code=1008)
        return

    await ws_manager.connect(ws)
    try:
        while True:
            # Keep connection alive; ignore client pings
            await ws.receive_text()
    except WebSocketDisconnect:
        ws_manager.disconnect(ws)
    except Exception:
        ws_manager.disconnect(ws)
