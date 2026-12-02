// Слова мини-игры «Знакомство» — ИДЕАЛЬНЫЙ СПИСОК для измерения уровня (решение владельца 2026-12-02: свой список, а не слова модулей — из него проще вытягивать метрики). ЧЕРНОВИК: состав утверждает владелец.
// Как подобраны (чтобы ответ говорил об уровне, а не о случайности):
//  • четыре ступени по шкале CEFR: 1 — A1, 2 — A2, 3 — B1, 4 — B2; в каждой ступени по три слова на проход (игре нужно не больше двух, третье — запас и разнообразие повторной игры);
//  • проход A (pass 'a': Пит говорит перевод, человек выбирает английское слово) меряет словарь; проход B (pass 'b': Пит говорит по-английски, человек выбирает перевод) — слух. Слова проходов разные;
//  • один очевидный перевод одним словом; нет слов, похожих на русские (ticket-билет годится, problem-проблема — нет): такие угадываются без знания языка;
//  • на слух не путаются с другим словом списка; темы разные (food, home, people, work, travel, feelings) — по ошибкам видно, какая тема слабее.
export const INTRO_STEPS = 4
export const INTRO_TOPICS = ['food', 'home', 'people', 'work', 'travel', 'feelings']
export const STEP_CEFR = { 1: 'A1', 2: 'A2', 3: 'B1', 4: 'B2' }

const w = (pass, step, en, ru, topic) => ({ pass, step, en, ru, topic })

export const INTRO_WORDS = [
  w('a', 1, 'water', 'вода', 'food'), w('a', 1, 'friend', 'друг', 'people'), w('a', 1, 'window', 'окно', 'home'),
  w('a', 2, 'kitchen', 'кухня', 'home'), w('a', 2, 'ticket', 'билет', 'travel'), w('a', 2, 'angry', 'злой', 'feelings'),
  w('a', 3, 'luggage', 'багаж', 'travel'), w('a', 3, 'salary', 'зарплата', 'work'), w('a', 3, 'reliable', 'надёжный', 'people'),
  w('a', 4, 'stubborn', 'упрямый', 'people'), w('a', 4, 'postpone', 'отложить', 'work'), w('a', 4, 'bitter', 'горький', 'food'),
  w('b', 1, 'bread', 'хлеб', 'food'), w('b', 1, 'mother', 'мама', 'people'), w('b', 1, 'door', 'дверь', 'home'),
  w('b', 2, 'borrow', 'одолжить', 'work'), w('b', 2, 'journey', 'поездка', 'travel'), w('b', 2, 'tired', 'уставший', 'feelings'),
  w('b', 3, 'advice', 'совет', 'people'), w('b', 3, 'delay', 'задержка', 'travel'), w('b', 3, 'proud', 'гордый', 'feelings'),
  w('b', 4, 'gather', 'собирать', 'people'), w('b', 4, 'hesitate', 'колебаться', 'feelings'), w('b', 4, 'shelter', 'укрытие', 'home'),
]

/** Слова прохода на ступени */
export const introWordsAt = (pass, step) => INTRO_WORDS.filter(x => x.pass === pass && x.step === step)
