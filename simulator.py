#!/usr/bin/env python3
"""Suraksha Hardware Simulator (Raspberry Pi 4).

Sends heartbeats every 30s and lets you trigger events via keyboard:
  m = Male entry (UNAUTHORIZED)
  f = Female entry
  t = Tamper (vibration sensor)
  n = Motion (PIR only)
  o = Go offline (pauses heartbeats)
  r = Come back online (resumes heartbeats & sends DEVICE_ONLINE)
  q = Quit
"""

from __future__ import annotations

import argparse
import base64
import os
import sys
import threading
import time
from datetime import datetime, timezone

import requests

# Tiny 1x100/low-res placeholder PNG (blurred alert thumbnail) encoded as base64
SAMPLE_SNAPSHOT_B64 = (
    "data:image/svg+xml;base64,"
    + base64.b64encode(
        b'<svg xmlns="http://www.w3.org/2000/svg" width="160" height="100">'
        b'<rect width="160" height="100" fill="#1e293b"/>'
        b'<circle cx="80" cy="38" r="16" fill="#94a3b8"/>'
        b'<rect x="52" y="58" width="56" height="34" rx="14" fill="#64748b"/>'
        b'<text x="8" y="16" fill="#f87171" font-size="10" font-family="monospace">CAM-01 LOW-RES</text>'
        b"</svg>"
    ).decode("ascii")
)


class PiSimulator:
    def __init__(self, server_url: str, device_id: str, api_key: str) -> None:
        self.server_url = server_url.rstrip("/")
        self.device_id = device_id
        self.api_key = api_key
        self.online = True
        self.battery_pct = 89
        self.network = "wifi"
        self.running = True
        self._headers = {
            "X-API-Key": self.api_key,
            "Content-Type": "application/json",
        }

    def send_heartbeat(self) -> None:
        if not self.online:
            return
        payload = {
            "device_id": self.device_id,
            "battery_pct": self.battery_pct,
            "network": self.network,
            "sensor": {"pir": False, "vibration": False},
        }
        try:
            r = requests.post(
                f"{self.server_url}/api/heartbeat",
                json=payload,
                headers=self._headers,
                timeout=5,
            )
            if r.ok:
                print(f"\r[HEARTBEAT] {self.device_id} online (bat={self.battery_pct}%)\n> ", end="", flush=True)
            else:
                print(f"\r[HEARTBEAT ERROR] {r.status_code}: {r.text}\n> ", end="", flush=True)
        except requests.RequestException as exc:
            print(f"\r[HEARTBEAT FAILED] {exc}\n> ", end="", flush=True)

    def send_event(self, event_type: str, confidence: float, pir: bool, vibration: bool, include_snapshot: bool = False) -> None:
        payload = {
            "device_id": self.device_id,
            "event_type": event_type,
            "confidence": confidence,
            "timestamp": datetime.now(timezone.utc).isoformat(),
            "snapshot_b64": SAMPLE_SNAPSHOT_B64 if include_snapshot else None,
            "sensor": {"pir": pir, "vibration": vibration},
            "battery_pct": self.battery_pct,
            "network": self.network,
        }
        try:
            r = requests.post(
                f"{self.server_url}/api/events",
                json=payload,
                headers=self._headers,
                timeout=5,
            )
            if r.ok:
                data = r.json()
                ev_id = data.get("event", {}).get("id")
                print(f"[EVENT SENT] {event_type} (id={ev_id}, conf={confidence})")
            else:
                print(f"[EVENT ERROR] {r.status_code}: {r.text}")
        except requests.RequestException as exc:
            print(f"[EVENT FAILED] {exc}")

    def heartbeat_loop(self) -> None:
        while self.running:
            self.send_heartbeat()
            for _ in range(30):
                if not self.running:
                    break
                time.sleep(1)


def main() -> int:
    parser = argparse.ArgumentParser(description="Suraksha Raspberry Pi 4 Simulator")
    parser.add_argument(
        "--url",
        default=os.getenv("SURAKSHA_SERVER_URL", "http://127.0.0.1:8000"),
        help="Backend base URL",
    )
    parser.add_argument(
        "--device-id",
        default=os.getenv("SURAKSHA_DEFAULT_DEVICE_ID", "pi-001"),
        help="Device ID",
    )
    parser.add_argument(
        "--api-key",
        default=os.getenv("SURAKSHA_DEFAULT_DEVICE_KEY", "suraksha-pi-001-secret-key"),
        help="Device X-API-Key",
    )
    args = parser.parse_args()

    sim = PiSimulator(args.url, args.device_id, args.api_key)
    hb_thread = threading.Thread(target=sim.heartbeat_loop, daemon=True)
    hb_thread.start()

    print(
        f"=== Suraksha Raspberry Pi Simulator ===\n"
        f"Target: {args.url} | Device: {args.device_id}\n"
        f"Commands:\n"
        f"  m = MALE_ENTRY (triggers critical alert)\n"
        f"  f = FEMALE_ENTRY\n"
        f"  t = TAMPER (triggers critical alert)\n"
        f"  n = MOTION\n"
        f"  o = Go OFFLINE (stops heartbeats; backend marks offline after 90s)\n"
        f"  r = Come back ONLINE\n"
        f"  q = Quit\n"
    )

    try:
        while True:
            cmd = input("> ").strip().lower()
            if cmd == "m":
                sim.online = True
                sim.send_event("MALE_ENTRY", confidence=0.94, pir=True, vibration=False, include_snapshot=True)
            elif cmd == "f":
                sim.online = True
                sim.send_event("FEMALE_ENTRY", confidence=0.96, pir=True, vibration=False, include_snapshot=False)
            elif cmd == "t":
                sim.online = True
                sim.send_event("TAMPER", confidence=0.99, pir=False, vibration=True, include_snapshot=True)
            elif cmd == "n":
                sim.online = True
                sim.send_event("MOTION", confidence=1.0, pir=True, vibration=False, include_snapshot=False)
            elif cmd == "o":
                sim.online = False
                print("[SIMULATOR] Device is now OFFLINE (heartbeats paused).")
            elif cmd == "r":
                sim.online = True
                print("[SIMULATOR] Device coming back ONLINE...")
                sim.send_event("DEVICE_ONLINE", confidence=1.0, pir=False, vibration=False)
            elif cmd == "q":
                break
            elif cmd:
                print("Unknown command. Use: m, f, t, n, o, r, q")
    except (KeyboardInterrupt, EOFError):
        pass
    finally:
        sim.running = False
        print("\nSimulator stopped.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
