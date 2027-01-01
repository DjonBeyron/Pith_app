// Итог мини-игры «Знакомство» → сигнал уровня и метрики для ленты (PLAN_RACE_INTEGRATION_FABLE.md, раздел 10; решения владельца 2026-12-02). Чистые функции.
// Каждый ответ — одно наблюдение модели уровня (shared/lib/level/levelModel.js: «материал сложности at, исход ok, вес»), поэтому брошенная посреди игра двигает уровень слабее сама собой: в ней меньше наблюдений.
// Проход A (перевод → слово) идёт в ось словаря (vocab), проход B (слово на слух → перевод) — в ось слуха (ear).
// Вес наблюдения — насколько ему можно верить:
//  • «не знаю» — 1: честный ответ, сомнений нет;
//  • верно голосом — 1; верно тапом — TAP_OK (одну из четырёх пилюль можно угадать);
//  • неверно — WRONG (мог знать и промахнуться); не успел — LATE (мог отвлечься);
//  • всё, что идёт в ось слуха, умножается на EAR_SHARE: отдельное слово расслышать легче, чем живую фразу в ленте, оценка слуха по игре завышена.
import { STEP_CEFR } from './introWords.js'
import { stairCeil } from './introStair.js'

export const STEP_LEVEL = { 0: 0.1, 1: 0.2, 2: 0.4, 3: 0.6, 4: 0.8 } // 0 — ступень «с нуля» (A0) лесенки первой игры // ступень игры → точка на шкале уровня 0..1 (сложность слайдов ленты: 0,25 / 0,5 / 0,75 — levelRules.DIFF_TO_LEVEL)
export const INTRO_WEIGHT = { unknown: 1, okVoice: 1, okTap: 0.6, wrong: 0.8, late: 0.5 }
export const EAR_SHARE = 0.7

const weightOf = (t, tap) => (t.result === 'ok' ? (tap ? INTRO_WEIGHT.okTap : INTRO_WEIGHT.okVoice) : INTRO_WEIGHT[t.result] ?? INTRO_WEIGHT.wrong)

/** Сигнал для модели уровня (levelModel.applySignal, type 'intro'): { a, b } — состояния проходов (introStair), tap — отвечал тапом */
export function introSignal({ a = null, b = null, tap = true } = {}) {
  const obs = []
  for (const t of a?.trials ?? []) obs.push({ axis: 'vocab', at: STEP_LEVEL[t.step], ok: t.result === 'ok', weight: weightOf(t, tap) })
  for (const t of b?.trials ?? []) obs.push({ axis: 'ear', at: STEP_LEVEL[t.step], ok: t.result === 'ok', weight: +(weightOf(t, tap) * EAR_SHARE).toFixed(3) })
  return { type: 'intro', obs }
}

const avg = list => (list.length ? Math.round(list.reduce((x, y) => x + y, 0) / list.length) : null)

/**
 * Метрики игры (в профиль и журнал событий): сколько слов, исходы, доля «не знаю», среднее время верного ответа, потолок каждого прохода (ступень и CEFR), счёт по темам, выбранная тема,
 * режим ответа, закончена ли игра и чем кончился каждый проход ('full' — все слова, 'misses' — три промаха подряд, null — брошен).
 */
export function introMetrics({ a = null, b = null, tap = true, topic = null } = {}) {
  const all = [...(a?.trials ?? []), ...(b?.trials ?? [])]
  const count = r => all.filter(t => t.result === r).length
  const topics = {}
  for (const t of all) { const e = (topics[t.topic] ??= { ok: 0, n: 0 }); e.n++; if (t.result === 'ok') e.ok++ }
  const ceil = s => { const c = s ? stairCeil(s) : 0; return { step: c, cefr: STEP_CEFR[c] ?? null } }
  return {
    words: all.length, ok: count('ok'), wrong: count('wrong'), unknown: count('unknown'), late: count('late'),
    unknownShare: all.length ? +(count('unknown') / all.length).toFixed(2) : 0,
    avgOkMs: avg(all.filter(t => t.result === 'ok' && t.ms != null).map(t => t.ms)),
    vocab: ceil(a), ear: ceil(b), topics, topic,
    mode: tap ? 'tap' : 'voice', partial: !(a?.done && b?.done), stopA: a?.stop ?? null, stopB: b?.stop ?? null,
  }
}
