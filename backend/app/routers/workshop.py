from __future__ import annotations

import json

from fastapi import APIRouter, BackgroundTasks, File, Form, HTTPException, Response, UploadFile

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
from ..services.stl_generator import (
    OrientationType,
    TierType,
    generate_all_tiers_zip,
    generate_arranged_plate_stl,
    generate_book_blank_stl,
)

router = APIRouter(prefix="/api/workshop", tags=["workshop"])


def _normalize_bleed_mm(val: object) -> float:
    try:
        num = float(val)  # type: ignore[arg-type]
    except (TypeError, ValueError):
        return 0.0
    return min((0.0, 0.75, 1.5), key=lambda opt: abs(opt - num))


def _load_admin_config(conn) -> dict:
    row = conn.execute("SELECT value_json FROM studio_settings WHERE key = 'admin_config'").fetchone()
    saved = json.loads(row["value_json"]) if row else {}
    cfg = {**DEFAULT_ADMIN_CONFIG, **saved}

    if "wrapBleedMm" not in saved:
        cfg["wrapBleedMm"] = 1.5 if saved.get("wrapBleedEnabled") else 0.0
    cfg["wrapBleedMm"] = _normalize_bleed_mm(cfg.get("wrapBleedMm"))
    cfg["wrapBleedEnabled"] = cfg["wrapBleedMm"] > 0

    if cfg.get("printQuality") not in ("normal", "best"):
        cfg["printQuality"] = "best"
    if cfg.get("labelFinish") not in ("plain", "matte", "glossy"):
        cfg["labelFinish"] = "plain"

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
def get_printers(refresh: bool = False):
    with db_session() as conn:
        cfg = _load_admin_config(conn)
    return bambu_manager.get_printers(cfg, force_refresh=refresh)


@router.get("/plates")
def list_uploaded_plates():
    return bambu_manager.list_plates()


@router.post("/plates/upload")
async def upload_restock_plate(
    file: UploadFile = File(...),
    plateCategory: str = Form("mixed-jar"),
    title: str = Form(""),
    printerModel: str = Form(""),
    nozzleDiameter: str = Form(""),
    filamentType: str = Form(""),
):
    content = await file.read()
    try:
        return bambu_manager.save_uploaded_plate(
            file.filename or "plate.gcode.3mf",
            content,
            plate_category=plateCategory,
            title=title,
            printer_model_override=printerModel,
            nozzle_override=nozzleDiameter,
            material_override=filamentType,
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@router.delete("/plates/{plate_id}")
def delete_uploaded_plate(plate_id: str):
    if not bambu_manager.delete_plate(plate_id):
        raise HTTPException(status_code=404, detail="Uploaded plate not found.")
    return {"ok": True, "id": plate_id}


@router.get("/stl")
def download_book_blank_stl(
    tier: str = "standard",
    orientation: str = "upright",
    nfcRecess: bool = False,
):
    if orientation not in ("upright", "flat", "spine-down"):
        raise HTTPException(status_code=400, detail="Invalid orientation (use upright or flat).")
    ori_val: OrientationType = "flat" if orientation == "flat" else "upright"
    suffix = "nfc25" if nfcRecess else "solid"

    if tier == "all":
        zip_bytes = generate_all_tiers_zip(orientation=ori_val, nfc_recess=nfcRecess)
        return Response(
            content=zip_bytes,
            media_type="application/zip",
            headers={
                "Content-Disposition": f'attachment; filename="mini_book_blanks_{ori_val}_{suffix}.zip"'
            },
        )

    if tier not in ("thin", "standard", "brick"):
        raise HTTPException(status_code=400, detail="Invalid tier (use thin, standard, brick, or all).")
    tier_val: TierType = tier  # type: ignore[assignment]
    stl_bytes = generate_book_blank_stl(tier=tier_val, orientation=ori_val, nfc_recess=nfcRecess)
    return Response(
        content=stl_bytes,
        media_type="application/octet-stream",
        headers={
            "Content-Disposition": f'attachment; filename="book_blank_{tier_val}_{ori_val}_{suffix}.stl"'
        },
    )


@router.get("/stl-plate")
def download_arranged_plate_stl(
    printerModel: str = "a1-mini",
    plateCategory: str = "mixed-jar",
    orientation: str = "upright",
    nfcRecess: bool = False,
):
    if printerModel not in ("a1-mini", "p1s"):
        raise HTTPException(status_code=400, detail="Invalid printerModel (use a1-mini or p1s).")
    if plateCategory not in ("mixed-jar", "standard-only", "brick-only"):
        raise HTTPException(
            status_code=400,
            detail="Invalid plateCategory (use mixed-jar, standard-only, or brick-only).",
        )
    if orientation not in ("upright", "flat", "spine-down"):
        raise HTTPException(status_code=400, detail="Invalid orientation (use upright or flat).")
    ori_val: OrientationType = "flat" if orientation == "flat" else "upright"
    suffix = "nfc25" if nfcRecess else "solid"
    stl_bytes = generate_arranged_plate_stl(
        printer_model=printerModel,
        plate_category=plateCategory,
        orientation=ori_val,
        nfc_recess=nfcRecess,
    )
    return Response(
        content=stl_bytes,
        media_type="application/octet-stream",
        headers={
            "Content-Disposition": f'attachment; filename="plate_{plateCategory}_{printerModel}_{ori_val}_{suffix}.stl"'
        },
    )


@router.post("/restock")
def start_restock(payload: RestockRequest, background_tasks: BackgroundTasks):
    with db_session() as conn:
        cfg = _load_admin_config(conn)
    try:
        return bambu_manager.start_restock_plate(
            payload.printerId,
            payload.plateId,
            payload.plateClearConfirmed,
            cfg,
            ams_tray_index=payload.amsTrayIndex,
            uploaded_plate_id=payload.uploadedPlateId,
            background_tasks=background_tasks,
        )
    except ValueError as exc:
        print(f"[workshop] Restock blocked: {exc}", flush=True)
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except Exception as exc:
        print(f"[workshop] Restock error: {exc}", flush=True)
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
    data = payload.model_dump()
    if data.get("wrapBleedMm", 0.0) == 0.0 and data.get("wrapBleedEnabled") is True:
        bleed_mm = 1.5
    else:
        bleed_mm = _normalize_bleed_mm(data.get("wrapBleedMm", 0.0))
    data["wrapBleedMm"] = bleed_mm
    data["wrapBleedEnabled"] = bleed_mm > 0
    with db_session() as conn:
        conn.execute(
            "INSERT OR REPLACE INTO studio_settings (key, value_json) VALUES ('admin_config', ?)",
            (json.dumps(data),),
        )
        return _load_admin_config(conn)


@router.post("/reset-library")
def reset_studio_library(payload: ResetLibraryRequest):
    count = reset_library(payload.mode)
    return {"ok": True, "mode": payload.mode, "bookCount": count}
