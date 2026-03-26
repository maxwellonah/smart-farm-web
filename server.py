from __future__ import annotations

import hashlib
import json
import mimetypes
import os
import secrets
import threading
from copy import deepcopy
from datetime import datetime, timezone
from http import HTTPStatus
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from typing import Any
from urllib.parse import urlparse


BASE_DIR = Path(__file__).resolve().parent
DATA_DIR = BASE_DIR / "data"
DATA_FILE = DATA_DIR / "store.json"
HOST = os.environ.get("SMARTFARM_HOST", "127.0.0.1")
PORT = int(os.environ.get("SMARTFARM_PORT", "8000"))
PBKDF2_ROUNDS = 120_000


DEVICE_DEFAULTS: dict[str, dict[str, Any]] = {
    "tank": {
        "label": "Tank Level Sensor",
        "unit": "%",
        "min": 0,
        "max": 100,
        "value": 78,
        "mode": "sensor",
        "widgetType": "gauge",
        "protocol": "Wi-Fi",
        "channel": "V1",
        "connection": {
            "transport": "MQTT",
            "endpoint": "mqtt://broker.smartfarm.local:1883",
            "stream": "farm/tanks/main/level",
            "payloadPath": "level",
            "authType": "none",
            "authToken": "",
            "username": "",
            "passwordKey": "",
            "updateInterval": 15,
        },
        "sensorConfig": {
            "model": "JSN-SR04T",
            "dataPin": "",
            "triggerPin": "GPIO5",
            "echoPin": "GPIO18",
        },
        "calibration": {
            "tankHeight": 180,
            "emptyDistance": 160,
            "fullDistance": 20,
            "offset": 0,
        },
        "integrationNote": "Controller should publish computed water level for the tank widget.",
    },
    "soil": {
        "label": "Soil Moisture Sensor",
        "unit": "%",
        "min": 0,
        "max": 100,
        "value": 41,
        "mode": "sensor",
        "widgetType": "indicator",
        "protocol": "LoRa",
        "channel": "V2",
        "connection": {
            "transport": "MQTT",
            "endpoint": "mqtt://broker.smartfarm.local:1883",
            "stream": "farm/beds/north/moisture",
            "payloadPath": "moisture",
            "authType": "none",
            "authToken": "",
            "username": "",
            "passwordKey": "",
            "updateInterval": 20,
        },
        "sensorConfig": {
            "model": "Capacitive Soil Sensor v1.2",
            "dataPin": "GPIO34",
            "triggerPin": "",
            "echoPin": "",
        },
        "calibration": {
            "tankHeight": 0,
            "emptyDistance": 0,
            "fullDistance": 0,
            "offset": 0,
        },
        "integrationNote": "Send normalized moisture percentage from the ADC reader.",
    },
    "ph": {
        "label": "pH Sensor",
        "unit": "pH",
        "min": 0,
        "max": 14,
        "value": 6.4,
        "mode": "sensor",
        "widgetType": "gauge",
        "protocol": "Wi-Fi",
        "channel": "V3",
        "connection": {
            "transport": "MQTT",
            "endpoint": "mqtt://broker.smartfarm.local:1883",
            "stream": "farm/nutrients/ph",
            "payloadPath": "ph",
            "authType": "none",
            "authToken": "",
            "username": "",
            "passwordKey": "",
            "updateInterval": 30,
        },
        "sensorConfig": {
            "model": "Analog pH Probe",
            "dataPin": "GPIO35",
            "triggerPin": "",
            "echoPin": "",
        },
        "calibration": {
            "tankHeight": 0,
            "emptyDistance": 0,
            "fullDistance": 0,
            "offset": 0,
        },
        "integrationNote": "Apply probe calibration in firmware before publishing pH.",
    },
    "pump": {
        "label": "Water Pump",
        "unit": "L/min",
        "min": 0,
        "max": 80,
        "value": 32,
        "mode": "actuator",
        "widgetType": "toggle",
        "protocol": "Wi-Fi",
        "channel": "V4",
        "connection": {
            "transport": "MQTT",
            "endpoint": "mqtt://broker.smartfarm.local:1883",
            "stream": "farm/pumps/main/state",
            "payloadPath": "state",
            "authType": "none",
            "authToken": "",
            "username": "",
            "passwordKey": "",
            "updateInterval": 5,
        },
        "sensorConfig": {
            "model": "Relay Module",
            "dataPin": "GPIO26",
            "triggerPin": "",
            "echoPin": "",
        },
        "calibration": {
            "tankHeight": 0,
            "emptyDistance": 0,
            "fullDistance": 0,
            "offset": 0,
        },
        "integrationNote": "Publish actuator state and optional flow feedback from the pump controller.",
    },
    "valve": {
        "label": "Solenoid Valve",
        "unit": "%",
        "min": 0,
        "max": 100,
        "value": 100,
        "mode": "actuator",
        "widgetType": "toggle",
        "protocol": "Zigbee",
        "channel": "V5",
        "connection": {
            "transport": "MQTT",
            "endpoint": "mqtt://broker.smartfarm.local:1883",
            "stream": "farm/valves/line1/state",
            "payloadPath": "state",
            "authType": "none",
            "authToken": "",
            "username": "",
            "passwordKey": "",
            "updateInterval": 5,
        },
        "sensorConfig": {
            "model": "Solenoid Driver",
            "dataPin": "GPIO27",
            "triggerPin": "",
            "echoPin": "",
        },
        "calibration": {
            "tankHeight": 0,
            "emptyDistance": 0,
            "fullDistance": 0,
            "offset": 0,
        },
        "integrationNote": "Publish open or closed state and any fault flag from the driver.",
    },
    "hybrid": {
        "label": "Fertigation Mixer",
        "unit": "%",
        "min": 0,
        "max": 100,
        "value": 62,
        "mode": "hybrid",
        "widgetType": "combo",
        "protocol": "GSM",
        "channel": "V6",
        "connection": {
            "transport": "MQTT",
            "endpoint": "mqtt://broker.smartfarm.local:1883",
            "stream": "farm/fertigation/mixer",
            "payloadPath": "mixLevel",
            "authType": "none",
            "authToken": "",
            "username": "",
            "passwordKey": "",
            "updateInterval": 10,
        },
        "sensorConfig": {
            "model": "Flow + Relay Controller",
            "dataPin": "GPIO32",
            "triggerPin": "",
            "echoPin": "",
        },
        "calibration": {
            "tankHeight": 0,
            "emptyDistance": 0,
            "fullDistance": 0,
            "offset": 0,
        },
        "integrationNote": "Publish both sensor feedback and command acknowledgement from the mixer node.",
    },
    "custom": {
        "label": "Custom Device",
        "unit": "%",
        "min": 0,
        "max": 100,
        "value": 50,
        "mode": "sensor",
        "widgetType": "indicator",
        "protocol": "Bluetooth",
        "channel": "V7",
        "connection": {
            "transport": "MQTT",
            "endpoint": "mqtt://broker.smartfarm.local:1883",
            "stream": "farm/devices/custom",
            "payloadPath": "value",
            "authType": "none",
            "authToken": "",
            "username": "",
            "passwordKey": "",
            "updateInterval": 15,
        },
        "sensorConfig": {
            "model": "Custom Sensor",
            "dataPin": "",
            "triggerPin": "",
            "echoPin": "",
        },
        "calibration": {
            "tankHeight": 0,
            "emptyDistance": 0,
            "fullDistance": 0,
            "offset": 0,
        },
        "integrationNote": "Map the incoming payload to the dashboard value field.",
    },
}


def utc_now() -> str:
    return datetime.now(timezone.utc).isoformat()


def create_id(prefix: str) -> str:
    return f"{prefix}-{secrets.token_hex(8)}"


def normalize_email(value: Any) -> str:
    return str(value or "").strip().lower()


def safe_text(value: Any, fallback: str = "") -> str:
    text = str(value or "").strip()
    return text or fallback


def to_number(value: Any, fallback: float) -> float:
    try:
        return float(value)
    except (TypeError, ValueError):
        return fallback


def to_bool(value: Any, fallback: bool) -> bool:
    if value in (True, "true", "True", 1, "1"):
        return True
    if value in (False, "false", "False", 0, "0"):
        return False
    return fallback


def clamp(value: float, minimum: float, maximum: float) -> float:
    return min(max(value, minimum), maximum)


def deep_merge(base: dict[str, Any], updates: dict[str, Any]) -> dict[str, Any]:
    merged = deepcopy(base)
    for key, value in updates.items():
        if isinstance(value, dict) and isinstance(merged.get(key), dict):
            merged[key] = deep_merge(merged[key], value)
        else:
            merged[key] = value
    return merged


def hash_password(password: str) -> str:
    salt = secrets.token_hex(16)
    digest = hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), bytes.fromhex(salt), PBKDF2_ROUNDS)
    return f"{salt}${digest.hex()}"


def verify_password(password: str, encoded: str) -> bool:
    try:
        salt, digest = encoded.split("$", 1)
    except ValueError:
        return False
    probe = hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), bytes.fromhex(salt), PBKDF2_ROUNDS)
    return secrets.compare_digest(probe.hex(), digest)


def sync_device_mode_state(device: dict[str, Any]) -> None:
    if device["mode"] == "sensor":
        device["outputState"] = False
    elif device["mode"] == "actuator":
        device["value"] = device["max"] if device["outputState"] else device["min"]
    elif device["value"] <= device["min"]:
        device["outputState"] = False


def normalize_device(payload: dict[str, Any]) -> dict[str, Any]:
    type_id = payload.get("type") if payload.get("type") in DEVICE_DEFAULTS else "custom"
    defaults = DEVICE_DEFAULTS[type_id]
    minimum = to_number(payload.get("min"), defaults["min"])
    raw_maximum = to_number(payload.get("max"), defaults["max"])
    maximum = raw_maximum if raw_maximum > minimum else minimum + 1
    widget_type = payload.get("widgetType") if payload.get("widgetType") in {"gauge", "indicator", "toggle", "combo"} else defaults["widgetType"]
    mode = payload.get("mode") if payload.get("mode") in {"sensor", "actuator", "hybrid"} else defaults["mode"]
    connection = deep_merge(defaults["connection"], payload.get("connection") or {})
    sensor_config = deep_merge(defaults["sensorConfig"], payload.get("sensorConfig") or {})
    calibration = deep_merge(defaults["calibration"], payload.get("calibration") or {})
    device = {
        "id": payload.get("id") or create_id("device"),
        "name": safe_text(payload.get("name"), defaults["label"]),
        "zone": safe_text(payload.get("zone"), "Field Cluster"),
        "type": type_id,
        "widgetType": widget_type,
        "hardwareId": safe_text(payload.get("hardwareId"), f"{type_id.upper()}-{secrets.randbelow(900) + 100}"),
        "protocol": safe_text(payload.get("protocol"), defaults["protocol"]),
        "channel": safe_text(payload.get("channel"), defaults["channel"]),
        "mode": mode,
        "unit": safe_text(payload.get("unit"), defaults["unit"]),
        "min": minimum,
        "max": maximum,
        "value": clamp(to_number(payload.get("value"), defaults["value"]), minimum, maximum),
        "connected": to_bool(payload.get("connected"), True),
        "outputState": to_bool(payload.get("outputState"), False),
        "connection": {
            "transport": safe_text(connection.get("transport"), defaults["connection"]["transport"]),
            "endpoint": safe_text(connection.get("endpoint"), defaults["connection"]["endpoint"]),
            "stream": safe_text(connection.get("stream"), defaults["connection"]["stream"]),
            "payloadPath": safe_text(connection.get("payloadPath"), defaults["connection"]["payloadPath"]),
            "authType": connection.get("authType") if connection.get("authType") in {"none", "token", "userpass"} else defaults["connection"]["authType"],
            "authToken": safe_text(connection.get("authToken"), defaults["connection"]["authToken"]),
            "username": safe_text(connection.get("username"), defaults["connection"]["username"]),
            "passwordKey": safe_text(connection.get("passwordKey"), defaults["connection"]["passwordKey"]),
            "updateInterval": max(1, int(to_number(connection.get("updateInterval"), defaults["connection"]["updateInterval"]))),
        },
        "sensorConfig": {
            "model": safe_text(sensor_config.get("model"), defaults["sensorConfig"]["model"]),
            "dataPin": safe_text(sensor_config.get("dataPin"), defaults["sensorConfig"]["dataPin"]),
            "triggerPin": safe_text(sensor_config.get("triggerPin"), defaults["sensorConfig"]["triggerPin"]),
            "echoPin": safe_text(sensor_config.get("echoPin"), defaults["sensorConfig"]["echoPin"]),
        },
        "calibration": {
            "tankHeight": to_number(calibration.get("tankHeight"), defaults["calibration"]["tankHeight"]),
            "emptyDistance": to_number(calibration.get("emptyDistance"), defaults["calibration"]["emptyDistance"]),
            "fullDistance": to_number(calibration.get("fullDistance"), defaults["calibration"]["fullDistance"]),
            "offset": to_number(calibration.get("offset"), defaults["calibration"]["offset"]),
        },
        "integrationNote": safe_text(payload.get("integrationNote"), defaults["integrationNote"]),
        "updatedAt": payload.get("updatedAt") or utc_now(),
    }
    sync_device_mode_state(device)
    return device


def sample_devices() -> list[dict[str, Any]]:
    return [
        normalize_device({"name": "Main Tank Level", "zone": "Water Storage", "type": "tank", "hardwareId": "ESP32-TANK-01", "value": 78, "connected": True}),
        normalize_device({"name": "Field 4 Soil Moisture", "zone": "North Bed", "type": "soil", "hardwareId": "LORA-SOIL-04", "value": 41, "connected": True}),
        normalize_device({"name": "Nutrient pH", "zone": "Mixing Bay", "type": "ph", "hardwareId": "PH-MIX-02", "value": 6.4, "connected": True}),
        normalize_device({"name": "Irrigation Pump A", "zone": "Pump House", "type": "pump", "hardwareId": "PUMP-A-01", "value": 32, "connected": True, "outputState": False}),
        normalize_device({"name": "Valve Line 1", "zone": "Zone A", "type": "valve", "hardwareId": "VALVE-A-01", "value": 100, "connected": True, "outputState": True}),
        normalize_device({"name": "Fertigation Mixer", "zone": "Blend Station", "type": "hybrid", "hardwareId": "MIX-CTRL-01", "value": 62, "connected": False}),
    ]


def sanitize_user(user: dict[str, Any]) -> dict[str, Any]:
    sanitized = deepcopy(user)
    sanitized.pop("passwordHash", None)
    return sanitized


class Store:
    def __init__(self) -> None:
        self.lock = threading.Lock()
        self.data = self._load()
        self._ensure_demo_user()

    def _load(self) -> dict[str, Any]:
        DATA_DIR.mkdir(parents=True, exist_ok=True)
        if DATA_FILE.exists():
            try:
                return json.loads(DATA_FILE.read_text(encoding="utf-8"))
            except json.JSONDecodeError:
                pass
        return {"users": [], "sessions": {}}

    def _save(self) -> None:
        DATA_DIR.mkdir(parents=True, exist_ok=True)
        DATA_FILE.write_text(json.dumps(self.data, indent=2), encoding="utf-8")

    def _ensure_demo_user(self) -> None:
        if any(normalize_email(user.get("email")) == "demo@smartfarm.app" for user in self.data["users"]):
            return
        timestamp = utc_now()
        self.data["users"].append({
            "id": create_id("user"),
            "name": "Demo Operator",
            "farmName": "SmartFarm Demo Site",
            "location": "Greenhouse A",
            "email": "demo@smartfarm.app",
            "passwordHash": hash_password("demo1234"),
            "createdAt": timestamp,
            "lastUpdatedAt": timestamp,
            "devices": sample_devices(),
        })
        self._save()

    def create_user(self, payload: dict[str, Any], devices: list[dict[str, Any]] | None = None) -> tuple[str, dict[str, Any]]:
        email = normalize_email(payload.get("email"))
        if not email:
            raise ValueError("Email is required.")
        if any(normalize_email(user.get("email")) == email for user in self.data["users"]):
            raise FileExistsError("An account with that email already exists.")
        password = safe_text(payload.get("password"))
        if len(password) < 6:
            raise ValueError("Password must be at least 6 characters.")
        timestamp = utc_now()
        user = {
            "id": create_id("user"),
            "name": safe_text(payload.get("name"), "Farm Operator"),
            "farmName": safe_text(payload.get("farmName"), "SmartFarm Control"),
            "location": safe_text(payload.get("location"), "Greenhouse A"),
            "email": email,
            "passwordHash": hash_password(password),
            "createdAt": timestamp,
            "lastUpdatedAt": timestamp,
            "devices": [normalize_device(device) for device in (devices or [])],
        }
        token = secrets.token_urlsafe(32)
        with self.lock:
            self.data["users"].append(user)
            self.data["sessions"][token] = {"userId": user["id"], "createdAt": timestamp}
            self._save()
        return token, sanitize_user(user)

    def login(self, email: str, password: str) -> tuple[str, dict[str, Any]]:
        normalized = normalize_email(email)
        with self.lock:
            user = next((item for item in self.data["users"] if normalize_email(item.get("email")) == normalized), None)
            if not user or not verify_password(password, user["passwordHash"]):
                raise PermissionError("Invalid email or password.")
            token = secrets.token_urlsafe(32)
            self.data["sessions"][token] = {"userId": user["id"], "createdAt": utc_now()}
            self._save()
            return token, sanitize_user(user)

    def logout(self, token: str) -> None:
        with self.lock:
            self.data["sessions"].pop(token, None)
            self._save()

    def user_for_token(self, token: str) -> dict[str, Any]:
        with self.lock:
            session = self.data["sessions"].get(token)
            if not session:
                raise PermissionError("Authentication required.")
            user = next((item for item in self.data["users"] if item["id"] == session["userId"]), None)
            if not user:
                self.data["sessions"].pop(token, None)
                self._save()
                raise PermissionError("Authentication required.")
            return sanitize_user(user)

    def update_profile(self, user_id: str, payload: dict[str, Any]) -> dict[str, Any]:
        with self.lock:
            user = self._require_user(user_id)
            new_email = normalize_email(payload.get("email") or user["email"])
            if any(item["id"] != user_id and normalize_email(item.get("email")) == new_email for item in self.data["users"]):
                raise FileExistsError("An account with that email already exists.")
            user["name"] = safe_text(payload.get("name"), user["name"])
            user["farmName"] = safe_text(payload.get("farmName"), user["farmName"])
            user["location"] = safe_text(payload.get("location"), user["location"])
            user["email"] = new_email
            user["lastUpdatedAt"] = utc_now()
            self._save()
            return sanitize_user(user)

    def create_device(self, user_id: str, payload: dict[str, Any]) -> dict[str, Any]:
        with self.lock:
            user = self._require_user(user_id)
            device = normalize_device(payload)
            user["devices"].insert(0, device)
            user["lastUpdatedAt"] = utc_now()
            self._save()
            return sanitize_user(user)

    def update_device(self, user_id: str, device_id: str, changes: dict[str, Any]) -> tuple[dict[str, Any], dict[str, Any]]:
        with self.lock:
            user = self._require_user(user_id)
            for index, device in enumerate(user["devices"]):
                if device["id"] != device_id:
                    continue
                merged = deep_merge(device, changes)
                merged["id"] = device_id
                merged["updatedAt"] = utc_now()
                user["devices"][index] = normalize_device(merged)
                user["lastUpdatedAt"] = utc_now()
                self._save()
                return sanitize_user(user), deepcopy(user["devices"][index])
            raise LookupError("Device not found.")

    def delete_device(self, user_id: str, device_id: str) -> dict[str, Any]:
        with self.lock:
            user = self._require_user(user_id)
            user["devices"] = [device for device in user["devices"] if device["id"] != device_id]
            user["lastUpdatedAt"] = utc_now()
            self._save()
            return sanitize_user(user)

    def reset_devices(self, user_id: str) -> dict[str, Any]:
        with self.lock:
            user = self._require_user(user_id)
            user["devices"] = sample_devices()
            user["lastUpdatedAt"] = utc_now()
            self._save()
            return sanitize_user(user)

    def import_devices(self, user_id: str, payload: dict[str, Any]) -> dict[str, Any]:
        devices = payload.get("devices")
        if not isinstance(devices, list) or not devices:
            raise ValueError("No devices were provided.")
        with self.lock:
            user = self._require_user(user_id)
            profile = payload.get("profile") or {}
            if isinstance(profile, dict):
                user["name"] = safe_text(profile.get("name"), user["name"])
                user["farmName"] = safe_text(profile.get("farmName"), user["farmName"])
                user["location"] = safe_text(profile.get("location"), user["location"])
                imported_email = normalize_email(profile.get("email"))
                if imported_email and not any(item["id"] != user_id and normalize_email(item.get("email")) == imported_email for item in self.data["users"]):
                    user["email"] = imported_email
            user["devices"] = [normalize_device(device) for device in devices]
            user["lastUpdatedAt"] = utc_now()
            self._save()
            return sanitize_user(user)

    def sync_devices(self, user_id: str, payload: dict[str, Any]) -> dict[str, Any]:
        updates = payload.get("devices")
        if not isinstance(updates, list):
            raise ValueError("Devices payload is required.")
        with self.lock:
            user = self._require_user(user_id)
            by_id = {item["id"]: item for item in updates if isinstance(item, dict) and item.get("id")}
            for index, device in enumerate(user["devices"]):
                update = by_id.get(device["id"])
                if not update:
                    continue
                merged = deep_merge(device, {
                    "value": update.get("value", device["value"]),
                    "connected": update.get("connected", device["connected"]),
                    "outputState": update.get("outputState", device["outputState"]),
                    "updatedAt": utc_now(),
                })
                user["devices"][index] = normalize_device(merged)
            user["lastUpdatedAt"] = utc_now()
            self._save()
            return sanitize_user(user)

    def ingest_telemetry(self, payload: dict[str, Any]) -> dict[str, Any]:
        hardware_id = safe_text(payload.get("hardwareId"))
        stream = safe_text(payload.get("stream"))
        auth_token = safe_text(payload.get("authToken"))
        if not hardware_id and not stream:
            raise ValueError("hardwareId or stream is required.")
        with self.lock:
            for user in self.data["users"]:
                for index, device in enumerate(user["devices"]):
                    matched = hardware_id and device["hardwareId"] == hardware_id
                    matched = matched or (stream and device["connection"]["stream"] == stream)
                    if not matched:
                        continue
                    if device["connection"]["authType"] == "token" and device["connection"]["authToken"] and device["connection"]["authToken"] != auth_token:
                        raise PermissionError("Invalid device token.")
                    merged = deep_merge(device, {
                        "value": payload.get("value", device["value"]),
                        "connected": payload.get("connected", device["connected"]),
                        "outputState": payload.get("outputState", device["outputState"]),
                        "updatedAt": utc_now(),
                    })
                    user["devices"][index] = normalize_device(merged)
                    user["lastUpdatedAt"] = utc_now()
                    self._save()
                    return deepcopy(user["devices"][index])
        raise LookupError("Device not found.")

    def _require_user(self, user_id: str) -> dict[str, Any]:
        user = next((item for item in self.data["users"] if item["id"] == user_id), None)
        if not user:
            raise PermissionError("Authentication required.")
        return user


STORE = Store()


class SmartFarmHandler(BaseHTTPRequestHandler):
    server_version = "SmartFarm/1.0"

    def do_GET(self) -> None:
        try:
            parsed = urlparse(self.path)
            if parsed.path == "/api/health":
                self.send_json({"status": "ok"})
                return
            if parsed.path == "/api/auth/session":
                user = self.require_user()
                self.send_json({"user": user})
                return
            self.serve_static(parsed.path)
        except PermissionError as error:
            self.send_error_json(HTTPStatus.UNAUTHORIZED, str(error))
        except ValueError as error:
            self.send_error_json(HTTPStatus.BAD_REQUEST, str(error))

    def do_POST(self) -> None:
        try:
            parsed = urlparse(self.path)
            body = self.read_json_body()

            if parsed.path == "/api/auth/signup":
                token, user = STORE.create_user(body)
                self.send_json({"token": token, "user": user}, status=HTTPStatus.CREATED)
                return
            if parsed.path == "/api/auth/login":
                token, user = STORE.login(body.get("email", ""), body.get("password", ""))
                self.send_json({"token": token, "user": user})
                return
            if parsed.path == "/api/auth/logout":
                token = self.require_token()
                STORE.logout(token)
                self.send_json({"ok": True})
                return
            if parsed.path == "/api/devices":
                user = self.require_user()
                updated = STORE.create_device(user["id"], body.get("device") or {})
                self.send_json({"user": updated})
                return
            if parsed.path == "/api/devices/reset-samples":
                user = self.require_user()
                updated = STORE.reset_devices(user["id"])
                self.send_json({"user": updated})
                return
            if parsed.path == "/api/devices/import":
                user = self.require_user()
                updated = STORE.import_devices(user["id"], body)
                self.send_json({"user": updated})
                return
            if parsed.path == "/api/devices/sync":
                user = self.require_user()
                updated = STORE.sync_devices(user["id"], body)
                self.send_json({"user": updated})
                return
            if parsed.path == "/api/telemetry":
                device = STORE.ingest_telemetry(body)
                self.send_json({"ok": True, "device": device})
                return
            self.send_error_json(HTTPStatus.NOT_FOUND, "Route not found.")
        except PermissionError as error:
            self.send_error_json(HTTPStatus.UNAUTHORIZED, str(error))
        except FileExistsError as error:
            self.send_error_json(HTTPStatus.CONFLICT, str(error))
        except LookupError as error:
            self.send_error_json(HTTPStatus.NOT_FOUND, str(error))
        except ValueError as error:
            self.send_error_json(HTTPStatus.BAD_REQUEST, str(error))

    def do_PATCH(self) -> None:
        try:
            parsed = urlparse(self.path)
            body = self.read_json_body()
            user = self.require_user()

            if parsed.path == "/api/profile":
                updated = STORE.update_profile(user["id"], body)
                self.send_json({"user": updated})
                return

            segments = [segment for segment in parsed.path.split("/") if segment]
            if len(segments) == 3 and segments[:2] == ["api", "devices"]:
                updated_user, device = STORE.update_device(user["id"], segments[2], body.get("changes") or body)
                self.send_json({"user": updated_user, "device": device})
                return

            self.send_error_json(HTTPStatus.NOT_FOUND, "Route not found.")
        except PermissionError as error:
            self.send_error_json(HTTPStatus.UNAUTHORIZED, str(error))
        except FileExistsError as error:
            self.send_error_json(HTTPStatus.CONFLICT, str(error))
        except LookupError as error:
            self.send_error_json(HTTPStatus.NOT_FOUND, str(error))
        except ValueError as error:
            self.send_error_json(HTTPStatus.BAD_REQUEST, str(error))

    def do_DELETE(self) -> None:
        try:
            parsed = urlparse(self.path)
            user = self.require_user()
            segments = [segment for segment in parsed.path.split("/") if segment]
            if len(segments) == 3 and segments[:2] == ["api", "devices"]:
                updated = STORE.delete_device(user["id"], segments[2])
                self.send_json({"user": updated})
                return
            self.send_error_json(HTTPStatus.NOT_FOUND, "Route not found.")
        except PermissionError as error:
            self.send_error_json(HTTPStatus.UNAUTHORIZED, str(error))
        except LookupError as error:
            self.send_error_json(HTTPStatus.NOT_FOUND, str(error))

    def serve_static(self, path: str) -> None:
        target = "index.html" if path in {"/", ""} else path.lstrip("/")
        file_path = (BASE_DIR / target).resolve()
        if not str(file_path).startswith(str(BASE_DIR)) or not file_path.exists() or not file_path.is_file():
            self.send_error_json(HTTPStatus.NOT_FOUND, "File not found.")
            return
        content_type = mimetypes.guess_type(file_path.name)[0] or "application/octet-stream"
        payload = file_path.read_bytes()
        self.send_response(HTTPStatus.OK)
        self.send_header("Content-Type", content_type)
        self.send_header("Content-Length", str(len(payload)))
        self.send_header("Cache-Control", "no-cache")
        self.end_headers()
        self.wfile.write(payload)

    def read_json_body(self) -> dict[str, Any]:
        length = int(self.headers.get("Content-Length", "0"))
        if not length:
            return {}
        raw = self.rfile.read(length)
        if not raw:
            return {}
        try:
            parsed = json.loads(raw.decode("utf-8"))
        except json.JSONDecodeError as error:
            raise ValueError(f"Invalid JSON body: {error.msg}") from error
        if not isinstance(parsed, dict):
            raise ValueError("JSON body must be an object.")
        return parsed

    def require_token(self) -> str:
        header = self.headers.get("Authorization", "")
        if not header.startswith("Bearer "):
            raise PermissionError("Authentication required.")
        return header.removeprefix("Bearer ").strip()

    def require_user(self) -> dict[str, Any]:
        token = self.require_token()
        return STORE.user_for_token(token)

    def send_json(self, payload: dict[str, Any], status: HTTPStatus = HTTPStatus.OK) -> None:
        data = json.dumps(payload).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(data)))
        self.send_header("Cache-Control", "no-cache")
        self.end_headers()
        self.wfile.write(data)

    def send_error_json(self, status: HTTPStatus, message: str) -> None:
        self.send_json({"error": message}, status=status)

    def log_message(self, fmt: str, *args: Any) -> None:
        print(f"{self.address_string()} - {fmt % args}")


def run() -> None:
    mimetypes.add_type("application/javascript", ".js")
    server = ThreadingHTTPServer((HOST, PORT), SmartFarmHandler)
    print(f"SmartFarm backend running on http://{HOST}:{PORT}")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        server.server_close()


if __name__ == "__main__":
    try:
        run()
    except PermissionError as error:
        raise SystemExit(str(error))
    except FileExistsError as error:
        raise SystemExit(str(error))
    except LookupError as error:
        raise SystemExit(str(error))
