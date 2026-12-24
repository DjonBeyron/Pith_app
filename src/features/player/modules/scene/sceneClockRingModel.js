// Расчёты кольца «по часам звука» (useSceneClockRing.js) — чистые, без DOM.
// Шкала прохода — ЧИСТОЕ время звука: реплика i занимает [starts[i], starts[i] + plan[i]], закладок на стыки нет (стыки непредсказуемы: по журналам
// iPhone от 0,15 до 0,83 с; фиксированная закладка 0,7 с при стыке 0,2 с дала «отставание» и рывок вперёд — владелец 2026-12-24). Кольцо — ОДНА линейная
// анимация 0 → 1 длиной total. На стыке оно идёт дальше само (накат) и оказывается впереди звука на длину стыка; когда звук вернулся, это опережение
// съедается ЗАМЕДЛЕНИЕМ. Ускорений в обычном ходе нет. Скорость меняется только в моменты «зазвучал» и «сошлось» (момент схождения считается заранее).
export const NEAR_MS = 60        // опережение меньше — скорость не трогаем
export const SLOW = 0.88         // съедаем опережение после стыка
export const LAST_MIN = 0.8      // последняя реплика: скорость подбирается, чтобы прийти в 1 ровно к концу файла, но не ниже этого
export const COAST_MS = 450      // на стыке кольцо идёт 1×, пока не опередит звук на столько…
export const CRAWL = 0.3         // …дальше ползёт
export const STALL_MS = 1200     // звука нет дольше — кольцо стоит
export const STOP = 0.001        // «стоит» — почти нулевая скорость (pause()/play() анимации не используем)
export const BEHIND_MS = 350     // нештатно: кольцо отстало больше — единственный случай ускорения
export const FAST = 1.1
export const START_LAG_MS = 100  // часы файла в первую секунду набегают медленнее: анимация стартует на столько позже первого тика часов
export const END_MS = 200        // доводка до 1 по 'ended', если не дошло
export const END_SNAP = 0.02     // остаток меньше этой доли — сразу в конец

const clamp01 = v => Math.min(1, Math.max(0, Number.isFinite(v) ? v : 0))

/** Шкала прохода: начала реплик и общая длина (мс) */
export function ringTimeline(plan) {
  const starts = []
  let total = 0
  for (const d of plan) { starts.push(total); total += d }
  return { starts, total }
}

/** Положение звука на шкале (мс): реплика index, доля файла frac */
export const soundPos = ({ starts, total }, plan, index, frac) => Math.min(total, (starts[index] ?? total) + (plan[index] ?? 0) * clamp01(frac))

/** Звук пошёл (или разошлись нештатно): скорость кольца. ahead — кольцо впереди звука, мс; last — последняя реплика; ringLeft / soundLeft — сколько осталось до конца кольцу и звуку */
export function catchRate({ ahead, last = false, ringLeft = 0, soundLeft = 0 }) {
  if (!Number.isFinite(ahead)) return 1
  if (ahead < -BEHIND_MS) return FAST
  if (ahead <= NEAR_MS) return 1
  if (last && soundLeft > 0) return Math.round(Math.min(1, Math.max(LAST_MIN, ringLeft / soundLeft)) * 100) / 100
  return SLOW
}

/** Через сколько мс кольцо и звук сойдутся при скорости r (звук идёт 1×); не сойдутся — Infinity */
export const catchMs = (ahead, r) => (r === 1 || (ahead > 0) !== (r < 1) ? Infinity : Math.abs(ahead / (1 - r)))

/** Стык (звука нет): накат 1×, пока опережение меньше COAST_MS, дальше ползок; звука нет дольше STALL_MS — стоит. Начатое замедление не отменяем */
export function jointRate(ahead, silentMs, rate = 1) {
  if (silentMs > STALL_MS) return STOP
  if (ahead >= COAST_MS) return CRAWL
  return rate > 1 || rate === STOP ? 1 : rate
}

/** Конец прохода: кольцо на posMs из total → { finish: true } (остаток мал) либо { rate } — доехать за END_MS */
export function ringEnd(posMs, total) {
  const left = Math.max(0, total - posMs)
  if (left <= total * END_SNAP) return { finish: true, left }
  return { finish: false, left, rate: Math.max(1, left / END_MS) }
}

/** Наблюдение часов элемента годится для сверки? Часы идут, и это не «новый файл при старом номере реплики» (номер приходит позже: доля упала к нулю на той же реплике) */
export const soundUsable = ({ live, index, frac }, last) => !!live && !(last && index === last.index && clamp01(frac) + 0.5 < last.frac)
