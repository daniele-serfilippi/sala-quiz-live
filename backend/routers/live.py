"""Live quiz session. The server owns the clock: the timer deadline is stored in Mongo and
every state read finalizes an expired question, so refreshing any browser changes nothing."""

import uuid
from datetime import datetime, timedelta, timezone
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Query, Request
from pymongo import ReturnDocument
from pymongo.errors import DuplicateKeyError

from lib.auth import require_admin
from lib.db import db
from lib.participants import check_answer, check_issue, client_ip, count_answer, is_valid_device_id, issue_device_id
from models.quiz import (DEFAULT_DURATION, LETTERS, AnswerIn, AnswerOut, DeviceToken, LiveQuestion, LiveState, QuestionResult,
                         StartIn, Summary, now_utc)

router = APIRouter()
PROJ = {"_id": 0}


def _aware(dt: Optional[datetime]) -> Optional[datetime]:
    if dt is not None and dt.tzinfo is None:
        return dt.replace(tzinfo=timezone.utc)
    return dt


async def _current() -> Optional[dict]:
    return await db.sessions.find_one({"status": {"$ne": "ended"}}, PROJ, sort=[("started_at", -1)])


async def _compute_result(s: dict, index: int) -> dict:
    counts = {k: 0 for k in LETTERS}
    async for row in db.answers.aggregate([
        {"$match": {"session_id": s["id"], "index": index}},
        {"$group": {"_id": "$choice", "n": {"$sum": 1}}},
    ]):
        counts[row["_id"]] = row["n"]
    total = sum(counts.values())
    correct = s["questions"][index]["correct"]
    cc = counts[correct]
    cpct = round(cc / total * 100, 1) if total else 0.0
    wpct = round(100 - cpct, 1) if total else 0.0
    return {"index": index, "total": total, "counts": counts, "correct": correct,
            "correct_count": cc, "correct_pct": cpct, "wrong_pct": wpct}


async def _close(s: dict) -> dict:
    result = await _compute_result(s, s["index"])
    updated = await db.sessions.find_one_and_update(
        {"id": s["id"], "status": "open", "index": s["index"]},
        {"$set": {"status": "results", f"results.{s['index']}": result, "timer_ends_at": now_utc()}},
        projection=PROJ, return_document=ReturnDocument.AFTER)
    return updated or await db.sessions.find_one({"id": s["id"]}, PROJ)


async def _refresh(s: Optional[dict]) -> Optional[dict]:
    """Lock answers and compute results as soon as the server deadline has passed."""
    if s and s["status"] == "open" and _aware(s.get("timer_ends_at")) <= now_utc():
        return await _close(s)
    return s


def _summary(s: dict) -> Summary:
    results = [QuestionResult(**r) for _, r in sorted(s.get("results", {}).items(), key=lambda kv: int(kv[0]))]
    total = sum(r.total for r in results)
    correct = sum(r.correct_count for r in results)
    cpct = round(correct / total * 100, 1) if total else 0.0
    return Summary(questions_completed=len(results), total_questions=len(s["questions"]),
                   total_answers=total, correct_pct=cpct, wrong_pct=round(100 - cpct, 1) if total else 0.0,
                   results=results)


def _duration(s: dict) -> int:
    """Seconds for the current question (questions saved before this option existed use the default)."""
    qs = s.get("questions") or []
    idx = s.get("index", 0)
    return int(qs[idx].get("duration") or DEFAULT_DURATION) if 0 <= idx < len(qs) else DEFAULT_DURATION


async def _state(s: Optional[dict], device_id: Optional[str] = None) -> LiveState:
    if not s:
        return LiveState()
    idx = s["index"]
    status = s["status"]
    state = LiveState(session_id=s["id"], status=status, quiz_title=s["quiz_title"], index=idx,
                      total=len(s["questions"]), duration=_duration(s))
    if status in ("question", "open", "results"):
        q = s["questions"][idx]
        state.question = LiveQuestion(text=q["text"], options=q["options"], media=q.get("media"),
                                      correct=q["correct"] if status == "results" else None)
        state.answer_count = await db.answers.count_documents({"session_id": s["id"], "index": idx})
        if device_id:
            state.has_answered = bool(await db.answers.find_one(
                {"session_id": s["id"], "index": idx, "device_id": device_id}, {"_id": 1}))
    if status == "open":
        left = (_aware(s["timer_ends_at"]) - now_utc()).total_seconds() * 1000
        state.remaining_ms = max(0, int(left))
    if status == "results":
        r = s.get("results", {}).get(str(idx))
        state.result = QuestionResult(**r) if r else None
    if status == "finished":
        state.summary = _summary(s)
    return state


# ---------------- public ----------------

@router.get("/live/state", response_model=LiveState)
async def live_state(device_id: Optional[str] = Query(None, max_length=64)):
    return await _state(await _refresh(await _current()), device_id)


@router.post("/live/device", response_model=DeviceToken)
async def live_device(request: Request):
    """Give this phone a signed anonymous id (not linked to any person)."""
    check_issue(client_ip(request))
    return DeviceToken(device_id=await issue_device_id())


@router.post("/live/answer", response_model=AnswerOut)
async def live_answer(body: AnswerIn, request: Request):
    if not await is_valid_device_id(body.device_id):
        raise HTTPException(status_code=403, detail="Codice del dispositivo non valido: ricarica la pagina")
    ip = client_ip(request)
    check_answer(ip, body.session_id, body.index)
    s = await _refresh(await _current())
    if not s or s["id"] != body.session_id or s["index"] != body.index:
        raise HTTPException(status_code=409, detail="Questa domanda non è più attiva")
    if s["status"] != "open" or _aware(s["timer_ends_at"]) <= now_utc():
        raise HTTPException(status_code=409, detail="Le risposte sono chiuse")
    try:
        await db.answers.insert_one({"id": str(uuid.uuid4()), "session_id": s["id"], "index": s["index"],
                                     "device_id": body.device_id, "choice": body.choice,
                                     "created_at": now_utc()})
    except DuplicateKeyError:
        raise HTTPException(status_code=409, detail="Hai già risposto a questa domanda")
    count_answer(ip, s["id"], s["index"])
    return AnswerOut(ok=True)


# ---------------- admin controls ----------------

async def _require_current() -> dict:
    s = await _refresh(await _current())
    if not s:
        raise HTTPException(status_code=409, detail="Nessuna sessione attiva")
    return s


@router.post("/live/start", response_model=LiveState, dependencies=[Depends(require_admin)])
async def live_start(body: StartIn):
    quiz = await db.quizzes.find_one({"id": body.quiz_id}, PROJ)
    if not quiz:
        raise HTTPException(status_code=404, detail="Quiz non trovato")
    if not quiz["questions"]:
        raise HTTPException(status_code=400, detail="Il quiz non contiene domande")
    await db.sessions.update_many({"status": {"$ne": "ended"}}, {"$set": {"status": "ended", "ended_at": now_utc()}})
    s = {"id": str(uuid.uuid4()), "quiz_id": quiz["id"], "quiz_title": quiz["title"],
         "questions": quiz["questions"], "status": "question", "index": 0, "timer_ends_at": None,
         "results": {}, "started_at": now_utc()}
    await db.sessions.insert_one(s.copy())
    return await _state(s)


@router.post("/live/timer", response_model=LiveState, dependencies=[Depends(require_admin)])
async def live_timer():
    s = await _require_current()
    if s["status"] != "question":
        raise HTTPException(status_code=409, detail="Il timer può partire solo su una domanda non ancora aperta")
    s = await db.sessions.find_one_and_update(
        {"id": s["id"], "status": "question"},
        {"$set": {"status": "open", "timer_ends_at": now_utc() + timedelta(seconds=_duration(s))}},
        projection=PROJ, return_document=ReturnDocument.AFTER)
    return await _state(s)


@router.post("/live/close", response_model=LiveState, dependencies=[Depends(require_admin)])
async def live_close():
    s = await _require_current()
    if s["status"] == "open":
        s = await _close(s)
    return await _state(s)


@router.post("/live/next", response_model=LiveState, dependencies=[Depends(require_admin)])
async def live_next():
    s = await _require_current()
    if s["status"] == "open":
        raise HTTPException(status_code=409, detail="Chiudi prima la domanda in corso")
    if s["status"] == "finished":
        return await _state(s)
    nxt = s["index"] + 1
    update = {"status": "finished"} if nxt >= len(s["questions"]) else {"status": "question", "index": nxt, "timer_ends_at": None}
    s = await db.sessions.find_one_and_update({"id": s["id"]}, {"$set": update},
                                              projection=PROJ, return_document=ReturnDocument.AFTER)
    return await _state(s)


@router.post("/live/finish", response_model=LiveState, dependencies=[Depends(require_admin)])
async def live_finish():
    s = await _require_current()
    if s["status"] == "open":
        s = await _close(s)
    s = await db.sessions.find_one_and_update({"id": s["id"]}, {"$set": {"status": "finished"}},
                                              projection=PROJ, return_document=ReturnDocument.AFTER)
    return await _state(s)


@router.post("/live/end", response_model=LiveState, dependencies=[Depends(require_admin)])
async def live_end():
    await db.sessions.update_many({"status": {"$ne": "ended"}}, {"$set": {"status": "ended", "ended_at": now_utc()}})
    return LiveState()
