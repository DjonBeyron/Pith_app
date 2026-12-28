// Чекпойнт финала-диалога (владелец 2026-12-28: «чтобы было честно и с чекпойнтом»): выход на любом этапе не заставляет начинать с нуля. Только localStorage этого устройства,
// по пользователю (гость — тоже) + урок (или модуль у повторного визита) + номер визита; живёт CHECKPOINT_TTL_MS с последней записи, стирается, когда итог начислен.
// Запись: { v, at, started?, seen?, stage?, picks?, resume?, lessonDone?, unpaid? }
//   started — start_lesson уже прошёл (энергию за этот заход не списывать второй раз); seen — вступление чата показано (дальше — историей, без пауз и без обязательного кружка);
//   picks — ответы ученика и реплики Пита после репетиции; resume — шаг репетиции { step, picks, tr }; lessonDone — репетиция пройдена;
//   unpaid — сцена пройдена, начисления не подтверждены: { summary, log, args, baseXp, reward? } (при входе — сразу повтор, сцену заново проходить не надо).
// Разговор в кафе посередине не восстанавливается (состояние режиссёра, озвучка и микрофон): кафе начинается сначала, чат и репетиция не повторяются.

const KEY = 'pithy_final_cp_v1'
const VERSION = 1
export const CHECKPOINT_TTL_MS = 24 * 60 * 60 * 1000

/** null — без чекпойнта (предпросмотр админа: ни урока, ни модуля) */
export const checkpointKey = ({ userId = null, lessonId = null, moduleId = null, visit = 1 } = {}) => (lessonId || moduleId ? `${userId ?? 'guest'}|${lessonId ?? `m:${moduleId}`}|${visit}` : null)

const alive = (cp, now) => !!cp && cp.v === VERSION && now - cp.at < CHECKPOINT_TTL_MS
function readAll(now) {
  try {
    const all = JSON.parse(localStorage.getItem(KEY) || '{}') || {}
    return Object.fromEntries(Object.entries(all).filter(([, cp]) => alive(cp, now))) // устаревшее выбрасывается при первой же записи
  } catch { return {} }
}
const writeAll = all => { try { localStorage.setItem(KEY, JSON.stringify(all)) } catch { /* приватный режим / нет места: без чекпойнта */ } }

export const readCheckpoint = (key, now = Date.now()) => (key ? readAll(now)[key] ?? null : null)

/** Дописывает поля в запись (создаёт, если нет) и продлевает срок */
export function saveCheckpoint(key, patch, now = Date.now()) {
  if (!key) return
  const all = readAll(now)
  all[key] = { ...all[key], ...patch, v: VERSION, at: now }
  writeAll(all)
}

export function clearCheckpoint(key, now = Date.now()) {
  if (!key) return
  const all = readAll(now)
  delete all[key]
  writeAll(all)
}

/** С чего открывать финал: stage 'intro' | 'outro'; history — чат до этого места показывается сразу */
export function entryOf(cp) {
  const unpaid = cp?.unpaid?.args ? cp.unpaid : null
  const lessonDone = !!cp?.lessonDone, resume = lessonDone ? null : cp?.resume ?? null
  return { stage: unpaid ? 'outro' : 'intro', history: !!(unpaid || cp?.seen), picks: Array.isArray(cp?.picks) ? cp.picks : [], resume, paused: !!resume, lessonDone, unpaid }
}

/** Хранилище одного финала — то, что получает PitDialogFinal */
export const checkpointStore = key => ({ entry: entryOf(readCheckpoint(key)), save: patch => saveCheckpoint(key, patch), clear: () => clearCheckpoint(key) })
export const NO_CHECKPOINT = checkpointStore(null)
