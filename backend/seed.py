"""Idempotent seed: one example quiz with 10 Italian maintenance questions."""

import asyncio

from lib.db import db, ensure_indexes
from models.quiz import Question, Quiz

QUESTIONS = [
    ("Ogni quanto tempo è consigliabile far controllare gli estintori della Sala del Regno?",
     ["Ogni 10 anni", "Ogni 6 mesi", "Solo quando vengono usati", "Mai"], "B"),
    ("Prima di salire su una scala portatile, cosa è importante fare?",
     ["Controllarne lo stato e la stabilità", "Salire velocemente", "Usarla senza appoggio", "Portare oggetti pesanti in mano"], "A"),
    ("Qual è lo scopo principale della pulizia dei filtri dei condizionatori?",
     ["Cambiare il colore dell'aria", "Ridurre il rumore della strada", "Garantire aria pulita ed efficienza", "Nessuno"], "C"),
    ("Cosa bisogna fare se si nota un'uscita di emergenza bloccata?",
     ["Ignorarlo", "Aspettare la prossima settimana", "Coprirla con un cartello", "Liberarla subito e avvisare il responsabile"], "D"),
    ("Quale dispositivo di protezione è indicato quando si usano prodotti chimici per la pulizia?",
     ["Guanti protettivi", "Cappello di lana", "Sandali", "Occhiali da sole"], "A"),
    ("Perché è utile pulire regolarmente le grondaie?",
     ["Per decorare il tetto", "Per evitare infiltrazioni d'acqua", "Per far crescere le piante", "Non serve"], "B"),
    ("Prima di intervenire su un apparecchio elettrico, cosa si deve fare?",
     ["Toccare i fili per verificare", "Usare le mani bagnate", "Togliere l'alimentazione elettrica", "Chiamare un amico"], "C"),
    ("Dove si annotano gli interventi di manutenzione svolti?",
     ["Su un foglietto qualsiasi", "Non si annotano", "Sui social", "Nel registro della manutenzione"], "D"),
    ("Qual è un buon comportamento dopo aver usato gli attrezzi?",
     ["Pulirli e riporli al loro posto", "Lasciarli sul pavimento", "Portarli a casa", "Nasconderli"], "A"),
    ("Perché è importante una buona manutenzione della Sala del Regno?",
     ["Solo per l'aspetto estetico", "Per la sicurezza e un ambiente accogliente per tutti", "Non è importante", "Per spendere di più"], "B"),
]


async def main() -> None:
    await ensure_indexes()
    # Seed only once ever, so a quiz deleted by an admin never comes back.
    if await db.meta.find_one({"_id": "example_quiz_seeded"}):
        return
    if await db.quizzes.count_documents({}) == 0:
        quiz = Quiz(title="Esercitazione di esempio – Manutenzione",
                    questions=[Question(text=t, options=o, correct=c) for t, o, c in QUESTIONS])
        await db.quizzes.insert_one(quiz.model_dump())
    await db.meta.update_one({"_id": "example_quiz_seeded"}, {"$set": {"done": True}}, upsert=True)


if __name__ == "__main__":
    asyncio.run(main())
