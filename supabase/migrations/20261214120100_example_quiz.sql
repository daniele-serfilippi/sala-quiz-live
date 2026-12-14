-- Example quiz (from the original backend/seed.py), inserted once per database.
insert into public.quizzes (title, questions) values (
  'Esercitazione di esempio – Manutenzione',
  '[
 {
  "id": "8529e8d1-8664-493d-90cf-aea6e174f466",
  "text": "Ogni quanto tempo è consigliabile far controllare gli estintori della Sala del Regno?",
  "options": [
   "Ogni 10 anni",
   "Ogni 6 mesi",
   "Solo quando vengono usati",
   "Mai"
  ],
  "correct": "B",
  "media": null,
  "duration": 30
 },
 {
  "id": "718c48d4-0471-4ac3-8c88-ac110a6a9e4a",
  "text": "Prima di salire su una scala portatile, cosa è importante fare?",
  "options": [
   "Controllarne lo stato e la stabilità",
   "Salire velocemente",
   "Usarla senza appoggio",
   "Portare oggetti pesanti in mano"
  ],
  "correct": "A",
  "media": null,
  "duration": 30
 },
 {
  "id": "e9ad9cc5-5464-4e0f-af39-3e581da4bb39",
  "text": "Qual è lo scopo principale della pulizia dei filtri dei condizionatori?",
  "options": [
   "Cambiare il colore dell''aria",
   "Ridurre il rumore della strada",
   "Garantire aria pulita ed efficienza",
   "Nessuno"
  ],
  "correct": "C",
  "media": null,
  "duration": 30
 },
 {
  "id": "887ce22c-e681-4771-830a-568dbb86beca",
  "text": "Cosa bisogna fare se si nota un''uscita di emergenza bloccata?",
  "options": [
   "Ignorarlo",
   "Aspettare la prossima settimana",
   "Coprirla con un cartello",
   "Liberarla subito e avvisare il responsabile"
  ],
  "correct": "D",
  "media": null,
  "duration": 30
 },
 {
  "id": "febadac4-b5df-4376-9d29-188edd02f5ca",
  "text": "Quale dispositivo di protezione è indicato quando si usano prodotti chimici per la pulizia?",
  "options": [
   "Guanti protettivi",
   "Cappello di lana",
   "Sandali",
   "Occhiali da sole"
  ],
  "correct": "A",
  "media": null,
  "duration": 30
 },
 {
  "id": "fd25a0b7-e3fb-4eee-a7a7-da3944af37ef",
  "text": "Perché è utile pulire regolarmente le grondaie?",
  "options": [
   "Per decorare il tetto",
   "Per evitare infiltrazioni d''acqua",
   "Per far crescere le piante",
   "Non serve"
  ],
  "correct": "B",
  "media": null,
  "duration": 30
 },
 {
  "id": "76f3b60c-edea-4bd6-8e49-fc2abe312fa7",
  "text": "Prima di intervenire su un apparecchio elettrico, cosa si deve fare?",
  "options": [
   "Toccare i fili per verificare",
   "Usare le mani bagnate",
   "Togliere l''alimentazione elettrica",
   "Chiamare un amico"
  ],
  "correct": "C",
  "media": null,
  "duration": 30
 },
 {
  "id": "b00480c9-a6fe-47e3-a2f5-024df68f372f",
  "text": "Dove si annotano gli interventi di manutenzione svolti?",
  "options": [
   "Su un foglietto qualsiasi",
   "Non si annotano",
   "Sui social",
   "Nel registro della manutenzione"
  ],
  "correct": "D",
  "media": null,
  "duration": 30
 },
 {
  "id": "878c466f-d5c9-45da-85c5-4f6c056b4ada",
  "text": "Qual è un buon comportamento dopo aver usato gli attrezzi?",
  "options": [
   "Pulirli e riporli al loro posto",
   "Lasciarli sul pavimento",
   "Portarli a casa",
   "Nasconderli"
  ],
  "correct": "A",
  "media": null,
  "duration": 30
 },
 {
  "id": "027fd0df-6681-4ea8-a99c-f8c301f89469",
  "text": "Perché è importante una buona manutenzione della Sala del Regno?",
  "options": [
   "Solo per l''aspetto estetico",
   "Per la sicurezza e un ambiente accogliente per tutti",
   "Non è importante",
   "Per spendere di più"
  ],
  "correct": "B",
  "media": null,
  "duration": 30
 }
]'::jsonb);
