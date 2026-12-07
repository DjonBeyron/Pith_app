// Ходы этапа 2 «Фразы» игры «Встряхнём память» (CONCEPT_RACE.md, «Этап 2» → «Лента и круги»): из фраз плана (racePhraseData.phrasesOf) — что едет по широкой ленте на каждом ходу. Чистая функция без случайности.
// Круг один — «Скажи» (голосом): на каждую свою фразу (порядок плана) ДВА хода подряд — pass 1 (слова под маской, можно по словам) и pass 2 (та же фраза открытым текстом, сказать без остановок, racePhrasePasses.js).
// Тап-круги вырезаны (владелец 2026-11-24): «Пойми» (тап фразы по ситуации) и «Узнай» (тап смысла, режим «Пальцами») — с ними ушли три кандидата на ходу и запутыватели (имя round2* осталось прежним).
// Ход: { idx, target: фраза, pass: 1 | 2, cands: [{ key, cap, right, text }] } — cands — одна пилюля с текстом фразы.

/** Цели — свои фразы в порядке плана (фраза текущего урока первой, дальше свои со слабыми словами — так их кладёт слой данных); разные фразы — значит, одна и та же целью подряд не бывает */
const targetsOf = phrases => phrases.filter(p => p.own)

/** «Скажи»: по два хода на свою фразу (порядок плана) — проход 1 и проход 2 подряд */
export function round2SayTurns(phrases) {
  return targetsOf(phrases).flatMap(target => [1, 2].map(pass => ({ target, pass, cands: [{ key: target.key, cap: target.text, right: true, text: target.text }] }))).map((t, idx) => ({ idx, ...t }))
}

/** «Репетиция заказа», этап «Спрашивают в кафе»: по одному ходу на фразу с вопросом (p.ask) — pass 3: вопрос написан над лентой (с переводом), пилюля — ответ под маской; Пит вопрос не читает */
export function askTurns(phrases, from = 0) {
  return targetsOf(phrases).filter(p => p.ask).map((target, i) => ({ idx: from + i, target, pass: 3, ask: { text: target.ask, ru: target.askRu ?? '' }, cands: [{ key: target.key, cap: target.text, right: true, text: target.text }] }))
}
