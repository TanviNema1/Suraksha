# Suraksha — Women's Safety Monitoring System

**Suraksha** is a mobile-first, real-time safety monitoring dashboard designed for women-only hostels and PGs. It connects to a Raspberry Pi 4 edge device (running local TensorFlow Lite gender classification, PIR motion, and vibration sensors) and delivers instant, unmissable alerts to owners and wardens.

---

## Key Features

- **Instant Critical Alerts:** Full-screen flashing red modal, audible siren (with mute toggle), mobile vibration, and background PWA push notifications on `MALE_ENTRY` or `TAMPER` events. Alerts repeat every 60 seconds until acknowledged.
- **Quick Emergency Actions:** One-tap `tel:` links to call the Warden, Security, or Police (`100`), plus "Acknowledge" and "Mark as False Alarm" with notes.
- **Live Status & Device Health:** Real-time WebSocket updates showing `ALL CLEAR` / `ALERT` status, battery level, WiFi/GSM connectivity, PIR/vibration sensor states, and automatic `DEVICE_OFFLINE` detection after 90s of silence.
- **History & Analytics:** Filterable, searchable event logs with CSV export, snapshot inspection, hourly traffic charts, 30-day male alert trends, and false-alarm rate tracking.
- **Privacy-First Design:** No raw video is ever stored. Only optional, low-resolution thumbnails are saved—and snapshots can be disabled entirely in **Settings**.
- **Hardware Simulator:** Built-in CLI (`simulator.py`) to test alerts, heartbeats, and offline/online transitions without physical hardware.

---

## Tech Stack

| Layer | Technology |
| :--- | :--- |
| **Backend** | Python, FastAPI, WebSockets, SQLAlchemy, SQLite, PyJWT |
| **Frontend** | React, Vite, Tailwind CSS, Recharts, Lucide Icons |
| **PWA** | Web App Manifest + Service Worker (`sw.js`) for background notifications |
| **Simulator** | Python (`requests`) |

---

## Project Structure

```text
suraksha/
├── .env.example          # Environment variable template
├── package.json          # Root runner (`npm run dev`)
├── simulator.py          # Interactive Raspberry Pi 4 hardware simulator
├── backend/
│   ├── main.py           # FastAPI REST API, WebSocket manager & heartbeat watchdog
│   ├── models.py         # SQLAlchemy ORM models
│   ├── schemas.py        # Pydantic validation schemas
│   ├── auth.py           # JWT auth & per-device API key verification
│   ├── rate_limit.py     # Sliding-window rate limiter
│   ├── seed.py           # Seeds demo owner, device, contacts & 7 days of events
│   └── requirements.txt
└── frontend/
    ├── public/           # PWA manifest, service worker & icon
    └── src/
        ├── components/   # LiveStatus, AlertModal, HistoryLogs, AnalyticsView, SettingsView
        └── utils/        # Web Audio siren, vibration & push notification helpers
```

---

## Quick Start

### 1. Configure Environment (Optional)
```bash
cp .env.example .env
```

### 2. Set Up & Seed the Backend
```bash
cd backend
python3 -m venv .venv
./.venv/bin/pip install -r requirements.txt
./.venv/bin/python seed.py
cd ..
```

### 3. Install Frontend Dependencies
```bash
npm install
npm --prefix frontend install
```

### 4. Run Backend + Frontend Together
```bash
npm run dev
```

- **Dashboard UI:** `http://localhost:5173`
- **API Docs (Swagger):** `http://127.0.0.1:8000/docs`

> **Demo Account**
> - **Email:** `warden@suraksha.local`
> - **Password:** `suraksha123`
> - **Default Device ID:** `pi-001`
> - **Default Device API Key:** `suraksha-pi-001-secret-key`

---

## Testing with the Hardware Simulator

Run the simulator in a second terminal while the server is running:

```bash
./backend/.venv/bin/python simulator.py
```

The simulator sends a heartbeat every **30 seconds** and accepts these keyboard commands:

| Key | Action |
| :---: | :--- |
| `m` | Trigger **`MALE_ENTRY`** (opens full-screen red alert + siren) |
| `f` | Trigger **`FEMALE_ENTRY`** |
| `t` | Trigger **`TAMPER`** (vibration sensor alert) |
| `n` | Trigger **`MOTION`** (PIR sensor only) |
| `o` | Go **OFFLINE** (pauses heartbeats; backend raises `DEVICE_OFFLINE` after 90s) |
| `r` | Come back **ONLINE** (sends `DEVICE_ONLINE` & resumes heartbeats) |
| `q` | Quit simulator |

---

## API & Event JSON Schema

All device endpoints require the `X-API-Key: <device-api-key>` header.

### `POST /api/events`
```json
{
  "device_id": "pi-001",
  "event_type": "MALE_ENTRY",
  "confidence": 0.93,
  "timestamp": "2026-11-30T10:00:00Z",
  "snapshot_b64": "optional-low-res-base64-image",
  "sensor": { "pir": true, "vibration": false },
  "battery_pct": 87,
  "network": "wifi"
}
```
Supported `event_type` values: `MALE_ENTRY`, `FEMALE_ENTRY`, `TAMPER`, `MOTION`, `DEVICE_ONLINE`.

### `POST /api/heartbeat`
```json
{
  "device_id": "pi-001",
  "battery_pct": 87,
  "network": "wifi",
  "sensor": { "pir": false, "vibration": false }
}
```

---

## Raspberry Pi 4 Integration Guide

When deploying on the physical Raspberry Pi:
1. Run your TensorFlow Lite gender classifier and GPIO listeners (PIR + vibration) locally on the Pi.
2. Send a heartbeat to `POST http://<SERVER_URL>/api/heartbeat` every **30 seconds** with `X-API-Key`.
3. Whenever an entry or tamper event occurs, `POST` the JSON payload above to `http://<SERVER_URL>/api/events`.
4. **Privacy:** Do not stream or upload raw video. Only attach a small, blurred low-resolution base64 image (`snapshot_b64`) when snapshots are needed.
