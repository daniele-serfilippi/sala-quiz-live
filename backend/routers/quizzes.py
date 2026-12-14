from fastapi import APIRouter, Depends, HTTPException

from lib.auth import require_admin
from lib.db import db
from models.quiz import MAX_QUESTIONS, Question, QuestionIn, Quiz, QuizIn, now_utc

router = APIRouter(dependencies=[Depends(require_admin)])


async def _get(quiz_id: str) -> dict:
    doc = await db.quizzes.find_one({"id": quiz_id}, {"_id": 0})
    if not doc:
        raise HTTPException(status_code=404, detail="Quiz non trovato")
    return doc


@router.get("/quizzes", response_model=list[Quiz])
async def list_quizzes():
    return await db.quizzes.find({}, {"_id": 0}).sort("updated_at", -1).to_list(500)


@router.post("/quizzes", response_model=Quiz)
async def create_quiz(body: QuizIn):
    quiz = Quiz(title=body.title.strip())
    await db.quizzes.insert_one(quiz.model_dump())
    return quiz


@router.get("/quizzes/{quiz_id}", response_model=Quiz)
async def get_quiz(quiz_id: str):
    return await _get(quiz_id)


@router.put("/quizzes/{quiz_id}", response_model=Quiz)
async def rename_quiz(quiz_id: str, body: QuizIn):
    await _get(quiz_id)
    await db.quizzes.update_one({"id": quiz_id}, {"$set": {"title": body.title.strip(), "updated_at": now_utc()}})
    return await _get(quiz_id)


@router.post("/quizzes/{quiz_id}/duplicate", response_model=Quiz)
async def duplicate_quiz(quiz_id: str):
    """Copy a quiz (questions, answers, media and times) so next week's exercise can start from it."""
    src = await _get(quiz_id)
    title = f"{src['title']} (copia)"[:120]
    questions = [Question(**{k: v for k, v in q.items() if k != "id"}) for q in src.get("questions", [])]
    quiz = Quiz(title=title, questions=questions)
    await db.quizzes.insert_one(quiz.model_dump())
    return quiz


@router.delete("/quizzes/{quiz_id}")
async def delete_quiz(quiz_id: str):
    if (await db.quizzes.delete_one({"id": quiz_id})).deleted_count == 0:
        raise HTTPException(status_code=404, detail="Quiz non trovato")
    return {"ok": True}


@router.post("/quizzes/{quiz_id}/questions", response_model=Quiz)
async def add_question(quiz_id: str, body: QuestionIn):
    quiz = await _get(quiz_id)
    if len(quiz["questions"]) >= MAX_QUESTIONS:
        raise HTTPException(status_code=400, detail=f"Massimo {MAX_QUESTIONS} domande per quiz")
    q = Question(**body.model_dump())
    await db.quizzes.update_one({"id": quiz_id}, {"$push": {"questions": q.model_dump()}, "$set": {"updated_at": now_utc()}})
    return await _get(quiz_id)


@router.put("/quizzes/{quiz_id}/questions/{question_id}", response_model=Quiz)
async def update_question(quiz_id: str, question_id: str, body: QuestionIn):
    res = await db.quizzes.update_one(
        {"id": quiz_id, "questions.id": question_id},
        {"$set": {"questions.$": {"id": question_id, **body.model_dump()}, "updated_at": now_utc()}})
    if res.matched_count == 0:
        raise HTTPException(status_code=404, detail="Domanda non trovata")
    return await _get(quiz_id)


@router.delete("/quizzes/{quiz_id}/questions/{question_id}", response_model=Quiz)
async def delete_question(quiz_id: str, question_id: str):
    res = await db.quizzes.update_one(
        {"id": quiz_id}, {"$pull": {"questions": {"id": question_id}}, "$set": {"updated_at": now_utc()}})
    if res.matched_count == 0:
        raise HTTPException(status_code=404, detail="Quiz non trovato")
    return await _get(quiz_id)


@router.post("/quizzes/{quiz_id}/questions/{question_id}/move", response_model=Quiz)
async def move_question(quiz_id: str, question_id: str, direction: int = -1):
    quiz = await _get(quiz_id)
    qs = quiz["questions"]
    i = next((k for k, q in enumerate(qs) if q["id"] == question_id), None)
    if i is None:
        raise HTTPException(status_code=404, detail="Domanda non trovata")
    j = i + (1 if direction > 0 else -1)
    if 0 <= j < len(qs):
        qs[i], qs[j] = qs[j], qs[i]
        await db.quizzes.update_one({"id": quiz_id}, {"$set": {"questions": qs, "updated_at": now_utc()}})
    return await _get(quiz_id)
