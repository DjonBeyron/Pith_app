// Расчёты кольца «по часам звука» (useSceneClockRing.js) — чистые, без DOM.
// Шкала прохода в миллисекундах: реплика i занимает [starts[i], starts[i] + plan[i]], между репликами — стык JOINT_MS (на iPhone следующий файл
// стартует 0,3–0,5 с: журналы v3.3.580–581). Кольцо — ОДНА линейная анимация 0 → 1 длиной total на весь проход; со звуком её сводит только скорость
// воспроизведения (Animation.updatePlaybackRate, RATE_MIN…RATE_MAX): анимация не пересоздаётся и стиль по ходу не пишется.
export const JOINT_MS = 400      // закладка на стык в длине прохода
export const DEAD_MS = 60        // расхождение кольца и звука меньше этого — скорость ровно 1
export const RATE_MIN = 0.88
export const RATE_MAX = 1.12
export const CLOSE_MS = 1000     // за сколько сводим расхождение
export const STALL_MS = 800      // звук стоит дольше (а это не стык) — анимация на паузу
export const END_MS = 200        // доводка до 1 по 'ended', если не дошло
export const END_SNAP = 0.03     // остаток меньше этой доли — сразу в конец

const clamp01 = v => Math.min(1, Math.max(0, Number.isFinite(v) ? v : 0))

/** Шкала прохода: начала реплик и общая длина (мс) */
export function ringTimeline(plan, jointMs = JOINT_MS) {
  const starts = []
  let total = 0
  plan.forEach((d, i) => { starts.push(total); total += d + (i < plan.length - 1 ? jointMs : 0) })
  return { starts, total }
}

/** Положение звука на шкале (мс): реплика index, доля файла frac */
export const soundPos = ({ starts, total }, plan, index, frac) => Math.min(total, (starts[index] ?? total) + (plan[index] ?? 0) * clamp01(frac))

/** Скорость анимации по расхождению errMs = звук − кольцо (плюс — кольцо отстало): в мёртвой зоне 1, иначе сводим за CLOSE_MS в пределах RATE_MIN…RATE_MAX */
export function ringRate(errMs) {
  if (!Number.isFinite(errMs) || Math.abs(errMs) < DEAD_MS) return 1
  return Math.round(Math.min(RATE_MAX, Math.max(RATE_MIN, 1 + errMs / CLOSE_MS)) * 100) / 100
}

/** Конец прохода: кольцо на posMs из total → { finish: true } (остаток мал) либо { rate } — доехать за END_MS */
export function ringEnd(posMs, total) {
  const left = Math.max(0, total - posMs)
  if (left <= total * END_SNAP) return { finish: true, left }
  return { finish: false, left, rate: Math.max(1, left / END_MS) }
}

/** Наблюдение часов элемента годится для сверки? Часы идут, и это не «новый файл при старом номере реплики» (номер приходит позже: доля упала к нулю на той же реплике) */
export const soundUsable = ({ live, index, frac }, last) => !!live && !(last && index === last.index && clamp01(frac) + 0.5 < last.frac)

/** Стык: звука нет. Кольцо идёт само (скорость 1), пока не выбрало закладку на стык; вышло за неё (posMs дальше начала следующей реплики) — притормаживает, чтобы не убежать от звука */
export const jointRate = ({ starts, total }, lastIndex, posMs) => (posMs > (starts[lastIndex + 1] ?? total) ? RATE_MIN : 1)
