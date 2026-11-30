# Suraksha — Women's Safety Monitoring Dashboard

Real-time safety monitoring platform for women-only hostels and PGs. Receives entrance classification events (`MALE_ENTRY`, `FEMALE_ENTRY`, `TAMPER`, `MOTION`) and heartbeats from a Raspberry Pi 4 edge device and pushes instant, unmissable alerts to owners/wardens via WebSockets and PWA notifications.

## Setup

### 1. Environment Variables
Copy `.env.example` to `.env` if you want to customize secrets:
```bash
cp .env.example .env
```

### 2. Backend (FastAPI + SQLite)
```bash
cd backend
python3 -m venv .venv
./.venv/bin/pip install -r requirements.txt
./.venv/bin/python seed.py
```
Demo login: `warden@suraksha.local` / `suraksha123`

### 3. Frontend (React + Vite + Tailwind)
```bash
npm install
npm --prefix frontend install
```

### 4. Run Backend + Frontend Together
From `suraksha/`:
```bash
npm run dev
```
- **Dashboard UI:** `http://localhost:5173`
- **API & Docs:** `http://127.0.0.1:8000/docs`

### 5. Run Hardware Simulator
In a separate terminal from `suraksha/`:
```bash
./backend/.venv/bin/python simulator.py
```
Keyboard controls:
- `m` = Trigger `MALE_ENTRY` (fires full-screen red alert + siren)
- `f` = Trigger `FEMALE_ENTRY`
- `t` = Trigger `TAMPER` (fires critical alert)
- `n` = Trigger `MOTION`
- `o` = Go offline (pauses heartbeats; backend marks offline after 90s)
- `r` = Come back online

---

## Event JSON Schema (`POST /api/events`)

Header: `X-API-Key: <device-api-key>`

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

## Raspberry Pi Integration Guide

1. On the Raspberry Pi, run your TensorFlow Lite gender classifier + PIR/vibration GPIO listeners.
2. Send a heartbeat every 30s to `POST http://<SERVER_IP>:8000/api/heartbeat` with `X-API-Key: <device-api-key>`:
   ```json
   { "device_id": "pi-001", "battery_pct": 87, "network": "wifi", "sensor": { "pir": false, "vibration": false } }
   ```
3. When a person enters or tampering is detected, `POST` to `http://<SERVER_IP>:8000/api/events` with the JSON schema above. Do **not** stream raw video; optionally attach a small, blurred low-res JPEG/PNG base64 thumbnail only when needed.
