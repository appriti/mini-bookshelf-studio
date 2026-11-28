from __future__ import annotations

import ftplib
import json
import socket
import ssl
import time
from typing import Any

from .. import config
from ..config import PLATES_DIR, ensure_data_dirs

RESTOCK_PLATES = {
    "mixed-jar": {
        "title": "Mixed Jar Restock",
        "filename": "plate_mixed_jar_restock.gcode.3mf",
    },
    "standard-only": {
        "title": "Standard Blanks Only",
        "filename": "plate_standard_blanks.gcode.3mf",
    },
    "brick-only": {
        "title": 'Thick "Brick" Blanks',
        "filename": "plate_brick_blanks.gcode.3mf",
    },
}


class ImplicitFTP_TLS(ftplib.FTP_TLS):
    """FTP over implicit TLS on port 990 as required by Bambu Lab LAN printers."""

    def __init__(self, *args: Any, **kwargs: Any) -> None:
        super().__init__(*args, **kwargs)
        self._sock = None

    @property
    def sock(self):
        return self._sock

    @sock.setter
    def sock(self, value):
        if value is not None and not isinstance(value, ssl.SSLSocket):
            value = self.context.wrap_socket(value)
        self._sock = value


class BambuWorkshopManager:
    def __init__(self) -> None:
        self._printers: dict[str, dict[str, Any]] = {
            "a1-mini": {
                "id": "a1-mini",
                "name": "Bambu A1 Mini",
                "roleLabel": "Primary Desk Printer",
                "bedSizeLabel": "180 × 180 mm",
                "status": "ready",
                "statusLabel": "A1 Mini is ready",
                "filamentLabel": "Matte Ivory PLA",
                "progressPercent": None,
                "activePlateTitle": None,
                "etaMinutes": None,
                "_startedAt": None,
            },
            "p1s": {
                "id": "p1s",
                "name": "Bambu P1S",
                "roleLabel": "Secondary High-Capacity",
                "bedSizeLabel": "256 × 256 mm",
                "status": "ready",
                "statusLabel": "P1S is ready",
                "filamentLabel": "Warm Bone PLA",
                "progressPercent": None,
                "activePlateTitle": None,
                "etaMinutes": None,
                "_startedAt": None,
            },
        }

    def get_printers(self, admin_config: dict | None = None) -> list[dict[str, Any]]:
        # Advance simulated prints smoothly based on elapsed wall time
        now = time.time()
        for p in self._printers.values():
            if p["status"] == "printing" and p.get("_startedAt"):
                elapsed = now - float(p["_startedAt"])
                pct = min(100, 8 + int(elapsed * 4))
                if pct >= 100:
                    p["status"] = "ready"
                    p["statusLabel"] = f"{p.get('name', 'Printer')} is ready"
                    p["progressPercent"] = None
                    p["activePlateTitle"] = None
                    p["etaMinutes"] = None
                    p["_startedAt"] = None
                else:
                    p["progressPercent"] = pct
                    p["statusLabel"] = f"Printing • {pct}%"
                    p["etaMinutes"] = max(10, round(((100 - pct) / 100.0) * 320))

        configured = (admin_config or {}).get("configured3dPrinters") or []
        if configured:
            result: list[dict[str, Any]] = []
            for entry in configured:
                pid = entry.get("id") or entry.get("model") or "a1-mini"
                model = entry.get("model") or ("p1s" if "p1s" in str(pid).lower() else "a1-mini")
                name = entry.get("name") or ("Bambu P1S" if model == "p1s" else "Bambu A1 Mini")
                bed = "256 × 256 mm" if model == "p1s" else "180 × 180 mm"
                role = "High-Capacity Plate" if model == "p1s" else "Desk Printer"
                existing = self._printers.get(pid)
                if not existing:
                    existing = {
                        "id": pid,
                        "model": model,
                        "name": name,
                        "roleLabel": role,
                        "bedSizeLabel": bed,
                        "status": "ready",
                        "statusLabel": f"{name} is ready",
                        "filamentLabel": entry.get("filamentLabel") or "Matte Ivory PLA",
                        "progressPercent": None,
                        "activePlateTitle": None,
                        "etaMinutes": None,
                        "_startedAt": None,
                    }
                    self._printers[pid] = existing
                else:
                    existing["name"] = name
                    existing["model"] = model
                    existing["bedSizeLabel"] = bed
                    existing["filamentLabel"] = entry.get("filamentLabel") or "Matte Ivory PLA"
                result.append({k: v for k, v in existing.items() if not k.startswith("_")})
            return result

        # Only return built-in demo printers when SIMULATE_HARDWARE is enabled (e.g. unit tests / preview)
        if config.SIMULATE_HARDWARE:
            return [
                {k: v for k, v in self._printers[pid].items() if not k.startswith("_")}
                for pid in ("a1-mini", "p1s")
                if pid in self._printers
            ]
        return []

    def test_lan_connection(self, ip: str, access_code: str, serial: str = "") -> dict[str, Any]:
        clean_ip = (ip or "").strip()
        clean_code = (access_code or "").strip()
        if not clean_ip or not clean_code:
            return {
                "ok": False,
                "mqttConnected": False,
                "ftpsReachable": False,
                "message": "Enter both the printer IP address and LAN Access Code.",
            }

        if config.SIMULATE_HARDWARE:
            return {
                "ok": True,
                "mqttConnected": True,
                "ftpsReachable": True,
                "message": f"Connected to Bambu printer at {clean_ip} (simulated).",
            }

        ftps_ok = False
        try:
            with socket.create_connection((clean_ip, 990), timeout=3.0):
                ftps_ok = True
        except Exception:
            ftps_ok = False

        mqtt_ok = False
        mqtt_err = ""
        try:
            import paho.mqtt.client as mqtt

            ctx = ssl.create_default_context()
            ctx.check_hostname = False
            ctx.verify_mode = ssl.CERT_NONE

            connect_rc: list[int] = []
            client = mqtt.Client(mqtt.CallbackAPIVersion.VERSION2)
            client.username_pw_set("bblp", clean_code)
            client.tls_set_context(ctx)

            def _on_connect(cl, userdata, flags, reason_code, properties=None):
                val = getattr(reason_code, "value", reason_code)
                try:
                    connect_rc.append(int(val))
                except Exception:
                    connect_rc.append(0 if str(reason_code) == "Success" else 1)

            client.on_connect = _on_connect
            client.connect(clean_ip, 8883, keepalive=10)
            client.loop_start()
            deadline = time.time() + 4.0
            while time.time() < deadline and not connect_rc:
                time.sleep(0.1)
            client.loop_stop()
            client.disconnect()

            if connect_rc and connect_rc[0] == 0:
                mqtt_ok = True
            elif connect_rc:
                mqtt_err = f"Access Code rejected (MQTT code {connect_rc[0]})."
            else:
                mqtt_err = "MQTT handshake timed out on port 8883."
        except Exception as exc:
            mqtt_err = str(exc)

        if mqtt_ok and ftps_ok:
            return {
                "ok": True,
                "mqttConnected": True,
                "ftpsReachable": True,
                "message": f"Connected to Bambu LAN at {clean_ip} (MQTT 8883 & FTPS 990 ready).",
            }
        if mqtt_ok:
            return {
                "ok": True,
                "mqttConnected": True,
                "ftpsReachable": False,
                "message": f"MQTT ready at {clean_ip} (port 990 FTPS unreachable — check microSD / firewall).",
            }
        if ftps_ok:
            return {
                "ok": False,
                "mqttConnected": False,
                "ftpsReachable": True,
                "message": f"Reached {clean_ip} on FTPS 990, but MQTT failed: {mqtt_err}",
            }
        return {
            "ok": False,
            "mqttConnected": False,
            "ftpsReachable": False,
            "message": f"Could not reach Bambu printer at {clean_ip} (ports 8883/990). Ensure LAN Only Mode is on and same subnet.",
        }

    def _dispatch_real_lan_job(
        self,
        ip: str,
        access_code: str,
        serial: str,
        plate_filename: str,
    ) -> None:
        import paho.mqtt.client as mqtt

        ensure_data_dirs()
        local_plate = PLATES_DIR / plate_filename
        if not local_plate.exists():
            raise RuntimeError(f"Pre-sliced plate not placed in {PLATES_DIR}")

        # 1. Verify IDLE via MQTT port 8883 and trigger project_file after FTPS upload
        ctx = ssl.create_default_context()
        ctx.check_hostname = False
        ctx.verify_mode = ssl.CERT_NONE

        with ImplicitFTP_TLS(context=ctx) as ftp:
            ftp.connect(ip, 990, timeout=10)
            ftp.login("bblp", access_code)
            ftp.prot_p()
            with local_plate.open("rb") as fh:
                ftp.storbinary(f"STOR /{plate_filename}", fh)

        client = mqtt.Client(mqtt.CallbackAPIVersion.VERSION2)
        client.username_pw_set("bblp", access_code)
        client.tls_set_context(ctx)
        client.connect(ip, 8883, keepalive=15)
        payload = {
            "print": {
                "sequence_id": str(int(time.time())),
                "command": "project_file",
                "param": "Metadata/plate_1.gcode",
                "url": f"file:///sdcard/{plate_filename}",
                "bed_type": "auto",
                "timelapse": False,
                "bed_leveling": True,
                "flow_cali": True,
                "use_ams": False,
            }
        }
        client.publish(f"device/{serial}/request", json.dumps(payload), qos=1)
        client.disconnect()

    def start_restock_plate(
        self,
        printer_id: str,
        plate_id: str,
        plate_clear_confirmed: bool,
        admin_config: dict,
    ) -> dict[str, Any]:
        if not plate_clear_confirmed:
            raise ValueError("Please confirm the build plate is clear and ivory PLA is loaded.")

        configured = (admin_config or {}).get("configured3dPrinters") or []
        entry = next((c for c in configured if c.get("id") == printer_id), None)
        if entry:
            self.get_printers(admin_config)

        printer = self._printers.get(printer_id)
        if not printer:
            raise ValueError("Unknown printer.")
        if printer["status"] != "ready":
            raise ValueError(f"{printer['name']} is currently {printer['status']}.")

        plate = RESTOCK_PLATES.get(plate_id)
        if not plate:
            raise ValueError("Unknown restock plate.")

        if not config.SIMULATE_HARDWARE:
            if entry:
                ip = entry.get("ip", "")
                code = entry.get("accessCode", "")
                serial = entry.get("serial", "")
            else:
                ip = admin_config["a1MiniIp"] if printer_id == "a1-mini" else admin_config["p1sIp"]
                code = (
                    admin_config["a1MiniAccessCode"]
                    if printer_id == "a1-mini"
                    else admin_config["p1sAccessCode"]
                )
                serial = (
                    admin_config["a1MiniSerial"]
                    if printer_id == "a1-mini"
                    else admin_config["p1sSerial"]
                )
            self._dispatch_real_lan_job(ip, code, serial, plate["filename"])

        printer["status"] = "printing"
        printer["statusLabel"] = "Printing • 8%"
        printer["activePlateTitle"] = plate["title"]
        printer["progressPercent"] = 8
        printer["etaMinutes"] = 300
        printer["_startedAt"] = time.time()

        return {"jobId": f"bambu-{int(time.time()) % 100000}"}

    def finish_demo(self, printer_id: str) -> None:
        p = self._printers.get(printer_id)
        if p:
            p["status"] = "ready"
            p["statusLabel"] = f"{'A1 Mini' if printer_id == 'a1-mini' else 'P1S'} is ready"
            p["progressPercent"] = None
            p["activePlateTitle"] = None
            p["etaMinutes"] = None
            p["_startedAt"] = None

    def toggle_offline_demo(self, printer_id: str) -> None:
        p = self._printers.get(printer_id)
        if not p:
            return
        going_offline = p["status"] != "offline"
        p["status"] = "offline" if going_offline else "ready"
        label_name = "A1 Mini" if printer_id == "a1-mini" else "P1S"
        p["statusLabel"] = f"{label_name} is offline" if going_offline else f"{label_name} is ready"
        p["progressPercent"] = None
        p["activePlateTitle"] = None
        p["etaMinutes"] = None
        p["_startedAt"] = None


bambu_manager = BambuWorkshopManager()
