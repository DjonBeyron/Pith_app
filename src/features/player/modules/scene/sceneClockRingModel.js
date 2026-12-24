// Расчёты кольца «по часам звука» (useSceneClockRing.js) — чистые, без DOM.
// Шкала прохода в миллисекундах: реплика i занимает [starts[i], starts[i] + plan[i]], между репликами — стык JOINT_MS. Стык меряем ПО ЧАСАМ звука
// (конец часов одного файла → расчётный ноль часов следующего): в журналах iPhone v3.3.580–582 это 568, 615, 828, 692, 820, 611, 830, 689 мс — в среднем 0,7 с.
// Это больше, чем «play() → playing» (0,29–0,54 с): после события playing часы файла идут с отставанием ещё ~0,24 с. Кольцо — ОДНА линейная анимация 0 → 1 длиной total на весь проход. В обычном ходе её никто не трогает:
// пока кольцо и звук расходятся меньше чем на FIX_ON_MS, скорость ровно 1 (владелец 2026-12-24: «всё равно чуть подлагивает» — подстройка дёргала
// скорость 9 раз за проход ради 50–70 мс, которых глазом не видно). Разошлись сильнее — одна смена скорости до схождения, потом обратно 1.
export const JOINT_MS = 700      // закладка на стык в длине прохода (среднее по журналам iPhone, см. выше)
export const START_LAG_MS = 100  // часы файла в первую секунду набегают медленнее: анимация стартует на столько позже первого тика часов
export const FIX_ON_MS = 350     // расхождение, с которого начинается поправка
export const FIX_OFF_MS = 100    // сошлись до этого — скорость обратно 1
export const RATE_SLOW = 0.85
export const RATE_FAST = 1.15
export const STALL_MS = 1200     // звука нет дольше — анимация на паузу (стык столько не длится)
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

/** Скорость анимации по расхождению errMs = звук − кольцо (плюс — кольцо отстало) и текущей скорости: в обычном ходе 1; поправка включается с FIX_ON_MS и держится до FIX_OFF_MS */
export function ringFix(errMs, rate = 1) {
  if (!Number.isFinite(errMs)) return 1
  if (rate === 1) return Math.abs(errMs) >= FIX_ON_MS ? (errMs > 0 ? RATE_FAST : RATE_SLOW) : 1
  return Math.abs(errMs) < FIX_OFF_MS || (errMs > 0) !== (rate > 1) ? 1 : rate
}

/** Конец прохода: кольцо на posMs из total → { finish: true } (остаток мал) либо { rate } — доехать за END_MS */
export function ringEnd(posMs, total) {
  const left = Math.max(0, total - posMs)
  if (left <= total * END_SNAP) return { finish: true, left }
  return { finish: false, left, rate: Math.max(1, left / END_MS) }
}

/** Наблюдение часов элемента годится для сверки? Часы идут, и это не «новый файл при старом номере реплики» (номер приходит позже: доля упала к нулю на той же реплике) */
export const soundUsable = ({ live, index, frac }, last) => !!live && !(last && index === last.index && clamp01(frac) + 0.5 < last.frac)
