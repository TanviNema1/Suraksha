"""Seed script: creates demo owner, default Pi device, emergency contacts, and 7 days of events."""

from __future__ import annotations

import random
from datetime import datetime, timedelta, timezone

from auth import hash_password
from config import DEFAULT_DEVICE_ID, DEFAULT_DEVICE_KEY, DEMO_EMAIL, DEMO_PASSWORD
from database import Base, SessionLocal, engine
from models import AppSetting, Device, EmergencyContact, Event, Owner


def seed() -> None:
    Base.metadata.create_all(bind=engine)
    db = SessionLocal()
    try:
        # 1. Demo Owner
        owner = db.query(Owner).filter(Owner.email == DEMO_EMAIL).first()
        if not owner:
            owner = Owner(
                email=DEMO_EMAIL,
                name="Meera Sharma (PG Owner)",
                password_hash=hash_password(DEMO_PASSWORD),
            )
            db.add(owner)

        # 2. Default Device
        device = db.query(Device).filter(Device.device_id == DEFAULT_DEVICE_ID).first()
        if not device:
            device = Device(
                device_id=DEFAULT_DEVICE_ID,
                location_name="Hostel Block A - Main Gate",
                api_key=DEFAULT_DEVICE_KEY,
                status="online",
                battery_pct=88,
                network="wifi",
                pir_active=False,
                vibration_active=False,
                last_heartbeat=datetime.now(timezone.utc),
            )
            db.add(device)

        # 3. Default App Settings
        if not db.query(AppSetting).first():
            db.add(AppSetting())

        # 4. Emergency Contacts
        if db.query(EmergencyContact).count() == 0:
            db.add_all(
                [
                    EmergencyContact(name="Sunita Devi", role="Warden", phone="+919876543210"),
                    EmergencyContact(name="Gate Security Desk", role="Security", phone="+919811122233"),
                    EmergencyContact(name="Women's Helpline / Police", role="Police", phone="100"),
                ]
            )

        db.commit()

        # 5. Seed 7 days of historical events if events table is empty
        if db.query(Event).count() == 0:
            now = datetime.now(timezone.utc)
            events_to_add = []
            rng = random.Random(42)

            for day_offset in range(6, -1, -1):
                day_base = (now - timedelta(days=day_offset)).replace(
                    hour=6, minute=0, second=0, microsecond=0
                )
                # Female entries throughout the day
                for _ in range(rng.randint(10, 18)):
                    ts = day_base + timedelta(minutes=rng.randint(0, 960))
                    if ts > now:
                        continue
                    events_to_add.append(
                        Event(
                            device_id=DEFAULT_DEVICE_ID,
                            event_type="FEMALE_ENTRY",
                            confidence=round(rng.uniform(0.86, 0.99), 2),
                            timestamp=ts,
                            pir=True,
                            vibration=False,
                            battery_pct=rng.randint(78, 99),
                            network="wifi",
                            acknowledged=True,
                        )
                    )

                # Occasional motion
                for _ in range(rng.randint(3, 6)):
                    ts = day_base + timedelta(minutes=rng.randint(0, 960))
                    if ts > now:
                        continue
                    events_to_add.append(
                        Event(
                            device_id=DEFAULT_DEVICE_ID,
                            event_type="MOTION",
                            confidence=1.0,
                            timestamp=ts,
                            pir=True,
                            vibration=False,
                            battery_pct=rng.randint(78, 99),
                            network="wifi",
                            acknowledged=True,
                        )
                    )

                # Occasional past male entry (acknowledged)
                if day_offset > 0 and rng.random() < 0.7:
                    ts = day_base + timedelta(minutes=rng.randint(120, 800))
                    is_false = rng.random() < 0.25
                    events_to_add.append(
                        Event(
                            device_id=DEFAULT_DEVICE_ID,
                            event_type="MALE_ENTRY",
                            confidence=round(rng.uniform(0.84, 0.96), 2),
                            timestamp=ts,
                            pir=True,
                            vibration=False,
                            battery_pct=rng.randint(78, 95),
                            network="wifi",
                            acknowledged=True,
                            acknowledged_by="Meera Sharma (PG Owner)",
                            acknowledged_at=ts + timedelta(minutes=2),
                            ack_note="Delivery person turned away at gate" if not is_false else "Shadow misclassified",
                            false_alarm=is_false,
                        )
                    )

                # Occasional tamper alert in past days
                if day_offset in {2, 5}:
                    ts = day_base + timedelta(hours=14)
                    events_to_add.append(
                        Event(
                            device_id=DEFAULT_DEVICE_ID,
                            event_type="TAMPER",
                            confidence=0.99,
                            timestamp=ts,
                            pir=False,
                            vibration=True,
                            battery_pct=85,
                            network="gsm",
                            acknowledged=True,
                            acknowledged_by="Meera Sharma (PG Owner)",
                            acknowledged_at=ts + timedelta(minutes=3),
                            ack_note="Checked enclosure, door slammed nearby",
                            false_alarm=True,
                        )
                    )

            db.add_all(events_to_add)
            db.commit()
            print(f"Seeded {len(events_to_add)} historical events.")

        print(
            f"Seed complete!\n"
            f"  Demo Login : {DEMO_EMAIL} / {DEMO_PASSWORD}\n"
            f"  Device ID  : {DEFAULT_DEVICE_ID}\n"
            f"  API Key    : {DEFAULT_DEVICE_KEY}"
        )
    finally:
        db.close()


if __name__ == "__main__":
    seed()
