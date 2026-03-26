# SmartFarm Web Interface

SmartFarm dashboard with a Python backend, file-backed persistence, and a browser frontend for device management.

## Included

- User login and sign up flow backed by a server-side JSON store
- Blynk-style widgets for tank levels, soil moisture, pH, pumps, and valves
- Settings section for registering devices, selecting widget types, and saving connection metadata
- Device registry for changing widget mode, connection status, current value, and output state
- Advanced connection fields for transport, endpoint, stream/topic, auth, pin mapping, and calibration
- Telemetry ingest endpoint for ESP32 or other devices to push live readings
- Browser dashboard polling so posted telemetry appears in the open web app without a manual refresh

## Run

Run the backend from this folder:

```bash
python server.py
```

Then open:

```text
http://127.0.0.1:8000
```

## Demo account

- Email: `demo@smartfarm.app`
- Password: `demo1234`

## Notes

- User accounts, devices, and sessions persist in `data/store.json`.
- The frontend is served by `server.py` and uses the `/api/...` endpoints for auth and device changes.
- Hardware integration is still prototype-level: the backend now accepts telemetry, but you still need your ESP32 firmware or broker/client setup to publish to it.

## Telemetry Example

Post live sensor readings from your device:

```bash
curl -X POST http://127.0.0.1:8000/api/telemetry \
  -H "Content-Type: application/json" \
  -d "{\"hardwareId\":\"ESP32-TANK-01\",\"value\":71.4,\"connected\":true}"
```

The dashboard will pick up the change automatically while it is open. The response also returns the canonical
device state, so a device can inspect `device.outputState` or `device.value` after posting telemetry.

## API Overview

- `POST /api/auth/signup`
- `POST /api/auth/login`
- `POST /api/auth/logout`
- `GET /api/auth/session`
- `PATCH /api/profile`
- `POST /api/devices`
- `PATCH /api/devices/{deviceId}`
- `DELETE /api/devices/{deviceId}`
- `POST /api/devices/reset-samples`
- `POST /api/devices/import`
- `POST /api/devices/sync`
- `POST /api/telemetry`
