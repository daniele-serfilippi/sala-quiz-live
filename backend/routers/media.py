import logging
import uuid

import requests
from fastapi import APIRouter, Depends, File, HTTPException, Response, UploadFile
from starlette.concurrency import run_in_threadpool

from lib.auth import require_admin
from lib.db import db
from models.quiz import MediaRecord, Settings, now_utc
from storage import APP_NAME, get_object, put_object

router = APIRouter()
logger = logging.getLogger(__name__)

MIME_TYPES = {
    "jpg": "image/jpeg", "jpeg": "image/jpeg", "png": "image/png", "gif": "image/gif", "webp": "image/webp",
    "mp4": "video/mp4", "webm": "video/webm", "mov": "video/quicktime",
}
MAX_IMAGE = 10 * 1024 * 1024
MAX_VIDEO = 40 * 1024 * 1024


def _storage_error(exc: Exception) -> HTTPException:
    code = getattr(getattr(exc, "response", None), "status_code", None)
    logger.error("storage error: %s", code or exc)
    if code == 402:
        return HTTPException(402, "Archivio file temporaneamente sospeso (crediti esauriti)")
    if code == 439:
        return HTTPException(507, "Spazio di archiviazione esaurito")
    return HTTPException(502, "Archivio file non disponibile, riprova tra poco")


@router.post("/media", response_model=MediaRecord)
async def upload_media(file: UploadFile = File(...), member: dict = Depends(require_admin)):
    ext = file.filename.rsplit(".", 1)[-1].lower() if "." in (file.filename or "") else ""
    if ext not in MIME_TYPES:
        raise HTTPException(415, "Formato non supportato (usa JPG, PNG, GIF, WEBP, MP4, WEBM o MOV)")
    content_type = MIME_TYPES[ext]
    kind = "video" if content_type.startswith("video/") else "image"
    data = await file.read()
    if len(data) > (MAX_VIDEO if kind == "video" else MAX_IMAGE):
        raise HTTPException(413, "File troppo grande (max 10 MB immagini, 40 MB video)")
    mid = str(uuid.uuid4())
    try:
        result = await run_in_threadpool(put_object, f"{APP_NAME}/media/{mid}.{ext}", data, content_type)
    except (requests.RequestException, RuntimeError, OSError, ValueError) as exc:
        raise _storage_error(exc)
    record = {"id": mid, "kind": kind, "content_type": content_type, "original_filename": file.filename or "",
              "size": result.get("size", len(data)), "storage_path": result["path"], "owner_id": member["user_id"],
              "is_deleted": False, "created_at": now_utc()}
    await db.media.insert_one(record.copy())
    return MediaRecord(**record)


@router.get("/media", response_model=list[MediaRecord], dependencies=[Depends(require_admin)])
async def list_media():
    return await db.media.find({"is_deleted": False}, {"_id": 0}).sort("created_at", -1).to_list(500)


@router.delete("/media/{media_id}", dependencies=[Depends(require_admin)])
async def delete_media(media_id: str):
    res = await db.media.update_one({"id": media_id, "is_deleted": False}, {"$set": {"is_deleted": True}})
    if res.matched_count == 0:
        raise HTTPException(404, "File non trovato")
    return {"ok": True}


# Public: quiz images/videos are shown on the projector screen and home page.
@router.get("/media/{media_id}/file")
async def media_file(media_id: str):
    record = await db.media.find_one({"id": media_id, "is_deleted": False}, {"_id": 0})
    if not record:  # deleted files are no longer served to anyone
        raise HTTPException(404, "File non trovato")
    try:
        data, _ = await run_in_threadpool(get_object, record["storage_path"])
    except (requests.RequestException, RuntimeError, OSError, ValueError) as exc:
        raise _storage_error(exc)
    return Response(content=data, media_type=record["content_type"],
                    headers={"Cache-Control": "public, max-age=600"})


@router.get("/settings", response_model=Settings)
async def get_settings():
    doc = await db.settings.find_one({"id": "branding"}, {"_id": 0}) or {}
    return Settings(**doc)


@router.put("/settings", response_model=Settings, dependencies=[Depends(require_admin)])
async def put_settings(body: Settings):
    for mid in (body.logo_media_id, body.banner_media_id):
        if mid and not await db.media.find_one({"id": mid, "is_deleted": False, "kind": "image"}, {"_id": 1}):
            raise HTTPException(400, "Immagine non valida")
    body.site_title = body.site_title.strip()
    if not body.site_title:
        raise HTTPException(400, "Il titolo non può essere vuoto")
    await db.settings.update_one({"id": "branding"}, {"$set": body.model_dump()}, upsert=True)
    return body
