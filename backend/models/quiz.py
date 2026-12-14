import uuid
from datetime import datetime, timezone
from typing import Literal, Optional

from pydantic import BaseModel, Field

Letter = Literal["A", "B", "C", "D"]
LETTERS: list[str] = ["A", "B", "C", "D"]
MAX_QUESTIONS = 50
DEFAULT_DURATION = 30  # seconds per question unless the admin chooses more


def now_utc() -> datetime:
    return datetime.now(timezone.utc)


class MediaRef(BaseModel):
    id: str
    kind: Literal["image", "video"]


class QuestionIn(BaseModel):
    text: str = Field(min_length=1, max_length=600)
    options: list[str] = Field(min_length=4, max_length=4)
    correct: Letter
    media: Optional[MediaRef] = None
    duration: int = Field(default=DEFAULT_DURATION, ge=10, le=180)


class Question(QuestionIn):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))


class QuizIn(BaseModel):
    title: str = Field(min_length=1, max_length=120)


class Quiz(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    title: str
    questions: list[Question] = []
    created_at: datetime = Field(default_factory=now_utc)
    updated_at: datetime = Field(default_factory=now_utc)


# ---- live session ----

LiveStatus = Literal["idle", "question", "open", "results", "finished"]


class QuestionResult(BaseModel):
    index: int
    total: int
    counts: dict[str, int]
    correct: Letter
    correct_count: int
    correct_pct: float
    wrong_pct: float


class Summary(BaseModel):
    questions_completed: int
    total_questions: int
    total_answers: int
    correct_pct: float
    wrong_pct: float
    results: list[QuestionResult]


class LiveQuestion(BaseModel):
    text: str
    options: list[str]
    media: Optional[MediaRef] = None
    correct: Optional[Letter] = None  # only revealed once the question is closed


class LiveState(BaseModel):
    session_id: Optional[str] = None
    status: LiveStatus = "idle"
    quiz_title: str = ""
    index: int = 0
    total: int = 0
    duration: int = 30
    remaining_ms: int = 0
    answer_count: int = 0
    has_answered: bool = False
    question: Optional[LiveQuestion] = None
    result: Optional[QuestionResult] = None
    summary: Optional[Summary] = None


class StartIn(BaseModel):
    quiz_id: str


class AnswerIn(BaseModel):
    session_id: str
    index: int = Field(ge=0)
    device_id: str = Field(min_length=8, max_length=64)
    choice: Letter


class AnswerOut(BaseModel):
    ok: bool


class DeviceToken(BaseModel):
    device_id: str


# ---- media / settings / users ----

class MediaRecord(BaseModel):
    id: str
    kind: Literal["image", "video"]
    content_type: str
    original_filename: str
    size: int
    created_at: datetime


DEFAULT_SITE_TITLE = "Programma di manutenzione delle sale del regno"


class Settings(BaseModel):
    logo_media_id: Optional[str] = None
    banner_media_id: Optional[str] = None
    site_title: str = Field(DEFAULT_SITE_TITLE, min_length=1, max_length=80)


class Me(BaseModel):
    user_id: str
    email: str = ""
    role: str


class UserRow(BaseModel):
    user_id: str
    email: str = ""
    role: str
    is_owner: bool = False  # main administrator: cannot be demoted


class UsersList(BaseModel):
    roles: list[str]
    users: list[UserRow]


class RoleIn(BaseModel):
    role: str
