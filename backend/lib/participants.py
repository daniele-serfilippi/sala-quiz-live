"""Anti vote-stuffing for the anonymous answer endpoint.

- Device ids are issued by the server and signed (HMAC), so a script cannot invent unlimited ids.
- Issuing ids and sending answers are rate limited per client network (IP).
Limits are sized for a whole Kingdom Hall answering from the same Wi-Fi (one shared public IP).
The limiter is in-memory: fine for the single backend process this app runs.
"""

import hashlib
import hmac
import secrets
import time
from collections import defaultdict, deque

from fastapi import HTTPException, Request

from lib.db import db

TOKEN_ISSUE_LIMIT = (150, 600)    # max new device ids per IP every 10 minutes
ANSWER_BURST_LIMIT = (40, 5)      # max answers per IP every 5 seconds
ANSWERS_PER_QUESTION_PER_IP = 150  # max answers to a single question from one IP

_secret: bytes | None = None


async def _get_secret() -> bytes:
    """Random signing key kept in Mongo (created once), so tokens survive restarts and deploys."""
    global _secret
    if _secret is None:
        await db.meta.update_one({"_id": "participant_secret"},
                                 {"$setOnInsert": {"value": secrets.token_hex(32)}}, upsert=True)
        doc = await db.meta.find_one({"_id": "participant_secret"})
        _secret = bytes.fromhex(doc["value"])
    return _secret


def _sign(secret: bytes, raw: str) -> str:
    return hmac.new(secret, raw.encode(), hashlib.sha256).hexdigest()[:24]


async def issue_device_id() -> str:
    raw = secrets.token_hex(12)
    return f"{raw}.{_sign(await _get_secret(), raw)}"


async def is_valid_device_id(device_id: str) -> bool:
    raw, _, sig = device_id.partition(".")
    if not raw or not sig:
        return False
    return hmac.compare_digest(sig, _sign(await _get_secret(), raw))


def client_ip(request: Request) -> str:
    """Real client address. The platform's proxies append 2 hops (CDN, load balancer) to X-Forwarded-For,
    so the client is the 3rd entry from the right; anything further left is client-supplied and ignored."""
    hops = [h.strip() for h in request.headers.get("x-forwarded-for", "").split(",") if h.strip()]
    if len(hops) >= 3:
        return hops[-3]
    if hops:
        return hops[0]
    return request.client.host if request.client else "unknown"


_hits: dict[str, deque] = defaultdict(deque)
_counts: dict[str, int] = defaultdict(int)


def _too_many(key: str, limit: int, window: float) -> bool:
    now = time.monotonic()
    q = _hits[key]
    while q and q[0] <= now - window:
        q.popleft()
    if len(q) >= limit:
        return True
    q.append(now)
    return False


def _reject() -> HTTPException:
    return HTTPException(status_code=429, detail="Troppe richieste da questa rete, riprova tra poco")


def check_issue(ip: str) -> None:
    if _too_many(f"issue:{ip}", *TOKEN_ISSUE_LIMIT):
        raise _reject()


def check_answer(ip: str, session_id: str, index: int) -> None:
    if _too_many(f"answer:{ip}", *ANSWER_BURST_LIMIT):
        raise _reject()
    if _counts[f"{session_id}:{index}:{ip}"] >= ANSWERS_PER_QUESTION_PER_IP:
        raise _reject()


def count_answer(ip: str, session_id: str, index: int) -> None:
    key = f"{session_id}:{index}:{ip}"
    _counts[key] += 1
    if len(_counts) > 5000:  # keep memory bounded: old questions no longer matter
        for k in list(_counts)[:2500]:
            del _counts[k]
