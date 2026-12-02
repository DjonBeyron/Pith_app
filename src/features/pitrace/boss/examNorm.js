// Шкала реакции экзамена Мии как сигнал памяти (решение владельца 2026-12-02 — PROJECT.md). Зона считается не по секундам и не по положению пилюли, а по ВРЕМЕНИ НА РАЗДУМЬЕ
// (от конца подсказки Пита до начала ответа) в сравнении с ЛИЧНОЙ НОРМОЙ игрока — его обычным временем верного ответа в проходе A этой же игры. Темп речи и телефон влияют на норму и на экзамен одинаково.
// Все ручки — в EXAM_TUNE (одно место); EXAM_HELP — текст для админа «как это работает и что крутить». Сырое время пишется в журнал повторений (examEvents), чтобы пороги потом править по данным. Чистые функции.
export const EXAM_TUNE = {
  fast: 1.3,        // зелёная зона: время ≤ норма × fast
  mid: 2.5,         // жёлтая зона: время ≤ норма × mid; дальше — красная
  minSamples: 3,    // меньше верных ответов в проходе A — личной нормы нет, берётся defaultMs
  defaultMs: 1800,  // норма по умолчанию (нет данных: режим «Пальцами» в проходе A, старт с этапа)
  floorMs: 900,     // норма не бывает меньше: иначе у очень быстрого игрока зелёная зона недостижима
  ceilMs: 4000,     // и не больше: иначе у очень медленного зелёной станет любая пауза
}

export const EXAM_HELP = [
  'Зона слова считается по времени на раздумье: от конца подсказки Пита до начала ответа.',
  'Время сравнивается с личной нормой игрока — медианой его верных ответов в проходе A этой же игры.',
  `Зелёная — не дольше нормы × ${EXAM_TUNE.fast}; жёлтая — до нормы × ${EXAM_TUNE.mid}; красная — дольше.`,
  'В память: зелёная и верно — слово уходит в постоянную память; жёлтая или красная и верно — остаётся на ступени; не назвал — шаг вниз.',
  `Нет нормы (меньше ${EXAM_TUNE.minSamples} верных ответов) — берётся ${EXAM_TUNE.defaultMs} мс; норма держится в пределах ${EXAM_TUNE.floorMs}…${EXAM_TUNE.ceilMs} мс.`,
  'Что крутить: множители зон и пределы нормы — EXAM_TUNE в pitrace/boss/examNorm.js. Время, норма и зона каждого слова лежат в журнале повторений (review_events.events, source game, exam: true) — по ним видно, забываются ли «жёлтые» слова чаще «зелёных».',
]

const clamp = (x, t) => Math.min(t.ceilMs, Math.max(t.floorMs, x))

/** Личная норма, мс: медиана времён верных ответов прохода A (мс, только положительные); мало данных — defaultMs */
export function personalNorm(times, tune = EXAM_TUNE) {
  const list = (times ?? []).filter(x => Number.isFinite(x) && x > 0).sort((a, b) => a - b)
  if (list.length < tune.minSamples) return tune.defaultMs
  const mid = list.length >> 1
  return Math.round(clamp(list.length % 2 ? list[mid] : (list[mid - 1] + list[mid]) / 2, tune))
}

/** Зона ответа: 'fast' | 'mid' | 'slow' (имена зон — как у boss/bossScale.js) */
export function examZone(ms, norm, tune = EXAM_TUNE) {
  if (!(ms >= 0) || !(norm > 0)) return 'slow'
  return ms <= norm * tune.fast ? 'fast' : ms <= norm * tune.mid ? 'mid' : 'slow'
}

/** Исход слова для памяти: скорость не наказывает, а только не даёт повышения */
export const examOutcome = ({ ok, zone }) => (!ok ? 'again' : zone === 'fast' ? 'good' : 'hard')

/** Что писать в review_events.events слова экзамена (для будущей калибровки порогов) */
export const examEvents = ({ ms, norm, zone }) => ({ exam: true, ms: Number.isFinite(ms) ? Math.round(ms) : null, norm, zone })
