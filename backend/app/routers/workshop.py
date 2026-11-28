from __future__ import annotations

import json

from fastapi import APIRouter, HTTPException

from .. import config
from ..database import DEFAULT_ADMIN_CONFIG, db_session, reset_library
from ..models import (
    AdminConfigModel,
    BambuTestRequest,
    InkjetTestRequest,
    ResetLibraryRequest,
    RestockRequest,
)
from ..services.bambu import bambu_manager
from ..services.inkjet import (
    discover_available_printers,
    sync_cups_queue_uri,
    test_inkjet_connection,
)

router = APIRouter(prefix="/api/workshop", tags=["workshop"])


def _load_admin_config(conn) -> dict:
    row = conn.execute("SELECT value_json FROM studio_settings WHERE key = 'admin_config'").fetchone()
    saved = json.loads(row["value_json"]) if row else {}
    cfg = {**DEFAULT_ADMIN_CONFIG, **saved}

    # Auto-migrate existing customized A1 Mini IP into configured3dPrinters if missing
    if "configured3dPrinters" not in saved and saved.get("a1MiniIp") and saved.get("a1MiniIp") != DEFAULT_ADMIN_CONFIG["a1MiniIp"]:
        cfg["configured3dPrinters"] = [
            {
                "id": "a1-mini",
                "model": "a1-mini",
                "name": "Bambu A1 Mini",
                "ip": saved.get("a1MiniIp", ""),
                "accessCode": saved.get("a1MiniAccessCode", ""),
                "serial": saved.get("a1MiniSerial", ""),
                "filamentLabel": "Matte Ivory PLA",
            }
        ]

    # Auto-relay CUPS printer queue name from Docker/Unraid env or live CUPS default
    current_queue = (cfg.get("cupsPrinterName") or "").strip()
    is_placeholder = not current_queue or current_queue == DEFAULT_ADMIN_CONFIG["cupsPrinterName"]
    if is_placeholder:
        if config.CUPS_PRINTER_NAME:
            cfg["cupsPrinterName"] = config.CUPS_PRINTER_NAME
        else:
            discovered = discover_available_printers()
            if discovered.get("source") == "cups" and discovered.get("defaultPrinter"):
                cfg["cupsPrinterName"] = discovered["defaultPrinter"]

    paired_count = conn.execute("SELECT COUNT(*) FROM nfc_tags").fetchone()[0]
    cfg["nfcPoolPaired"] = int(paired_count)
    return cfg


@router.get("/inkjet-printers")
def get_inkjet_printers():
    return discover_available_printers()


@router.post("/inkjet-test")
def test_inkjet(payload: InkjetTestRequest):
    queue = payload.cupsPrinterName.strip()
    ip = payload.inkjetIp.strip()
    return test_inkjet_connection(queue, ip)


@router.post("/bambu-test")
def test_bambu_printer(payload: BambuTestRequest):
    return bambu_manager.test_lan_connection(payload.ip, payload.accessCode, payload.serial)


@router.get("/printers")
def get_printers():
    with db_session() as conn:
        cfg = _load_admin_config(conn)
    return bambu_manager.get_printers(cfg)


@router.post("/restock")
def start_restock(payload: RestockRequest):
    with db_session() as conn:
        cfg = _load_admin_config(conn)
    try:
        return bambu_manager.start_restock_plate(
            payload.printerId,
            payload.plateId,
            payload.plateClearConfirmed,
            cfg,
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(status_code=502, detail=str(exc)) from exc


@router.post("/printers/{printer_id}/finish-demo")
def finish_printer_demo(printer_id: str):
    bambu_manager.finish_demo(printer_id)
    return bambu_manager.get_printers()


@router.post("/printers/{printer_id}/toggle-offline-demo")
def toggle_printer_offline(printer_id: str):
    bambu_manager.toggle_offline_demo(printer_id)
    return bambu_manager.get_printers()


@router.get("/config", response_model=AdminConfigModel)
def get_workshop_config():
    with db_session() as conn:
        return _load_admin_config(conn)


@router.put("/config", response_model=AdminConfigModel)
def update_workshop_config(payload: AdminConfigModel):
    if payload.inkjetIp.strip() and payload.cupsPrinterName.strip():
        sync_cups_queue_uri(payload.cupsPrinterName, payload.inkjetIp)
    with db_session() as conn:
        conn.execute(
            "INSERT OR REPLACE INTO studio_settings (key, value_json) VALUES ('admin_config', ?)",
            (json.dumps(payload.model_dump()),),
        )
        return _load_admin_config(conn)


@router.post("/reset-library")
def reset_studio_library(payload: ResetLibraryRequest):
    count = reset_library(payload.mode)
    return {"ok": True, "mode": payload.mode, "bookCount": count}
