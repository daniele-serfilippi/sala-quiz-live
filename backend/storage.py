import hashlib
import mimetypes
import os
from pathlib import Path

import requests

# `or`, not a default= argument: the platform sets this to "" when it has no value.
STORAGE_BASE = (os.environ.get("INTEGRATION_PROXY_URL") or "").strip() or "https://integrations.emergentagent.com"
STORAGE_URL = STORAGE_BASE.rstrip("/") + "/objstore/api/v1/storage"
APP_NAME = "ele-sofia-quiz"

# Local fallback: with no EMERGENT_STORAGE_KEY, objects are kept on disk under LOCAL_STORAGE_DIR.
LOCAL_STORAGE_DIR = Path(os.environ.get("LOCAL_STORAGE_DIR") or Path(__file__).parent / "local_storage")


def storage_key() -> str | None:
    return os.environ.get("EMERGENT_STORAGE_KEY") or None


def _local_path(path: str) -> Path:
    root = LOCAL_STORAGE_DIR.resolve()
    target = (root / path).resolve()
    if root not in target.parents:
        raise ValueError(f"invalid storage path: {path}")
    return target


def put_object(path: str, data: bytes, content_type: str) -> dict:
    """Upload (overwrites silently if path exists). Returns {"path", "size", "etag"}."""
    key = storage_key()
    if key is None:
        target = _local_path(path)
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_bytes(data)
        return {"path": path, "size": len(data), "etag": hashlib.md5(data).hexdigest()}
    resp = requests.put(f"{STORAGE_URL}/objects/{path}",
                        headers={"X-Storage-Key": key, "Content-Type": content_type},
                        data=data, timeout=120)
    resp.raise_for_status()
    return resp.json()


def get_object(path: str) -> tuple[bytes, str]:
    """Download. Returns (content_bytes, content_type)."""
    key = storage_key()
    if key is None:
        target = _local_path(path)
        if not target.is_file():
            raise FileNotFoundError(path)
        return target.read_bytes(), mimetypes.guess_type(target.name)[0] or "application/octet-stream"
    resp = requests.get(f"{STORAGE_URL}/objects/{path}",
                        headers={"X-Storage-Key": key}, timeout=60)
    resp.raise_for_status()
    return resp.content, resp.headers.get("Content-Type", "application/octet-stream")
