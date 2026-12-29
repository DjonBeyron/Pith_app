// Состояние «знакомства» — первой, универсальной игры «Встряхни память» для нового пользователя (решения владельца 2026-12-28). Чистая модель и хранилище на устройстве; с профилем говорит shared/api/introApi.js.
// Шаги (step): none → offered (приглашение показано) → playing (игра идёт) → played (сыграно, ждёт рассказа Пита во вкладке «Моя память») → done (знакомство пройдено).
// Что решает модель:
//  • introDecision — предлагать ли сейчас, нужен ли замок (никуда не уйти, пока не сыграл), можно ли запустить вручную:
//      – первое посещение: предлагаем и держим замок;
//      – «не сейчас» допустимо: повтор на следующий день, потом ещё через день (OFFER_GAPS_DAYS), дальше только вручную;
//      – замок только у нового пользователя, только пока знакомство не пройдено и не отложено;
//      – СТРАХОВКИ: игра не собирается (ready.ok === false) — ни приглашения, ни замка; человек пришёл во вторую сессию, не сыграв, — приглашение прошлой сессии считается отказом (introVisit), замка нет;
//      – действующий ученик (existing: есть слова в памяти или начатые / пройденные уроки) — без приглашения и замка, только по желанию (manual).
//  • брошенная посреди игра не продолжается: markAborted возвращает шаг «приглашение», следующая игра начинается заново.
//  • mergeIntro — перенос гостя в профиль и сведение двух устройств: «пройдено» из профиля главнее локального, счётчики и даты — по максимуму.
// Режим «новенький» (shared/lib/newbieSim.js): ключ начинается с pithy_ — в песочнице состояние своё и чистое, владелец проходит знакомство заново, не трогая настоящее.
export const INTRO_KEY = 'pithy_intro_v1'
export const STEPS = ['none', 'offered', 'playing', 'played', 'done']
export const OFFER_GAPS_DAYS = [1, 1] // через сколько дней после отказа предлагаем снова: после первого — на следующий день, после второго — ещё через день; отказов больше — только вручную
export const MAX_DECLINES = OFFER_GAPS_DAYS.length + 1
export const SESSION_GAP_MS = 30 * 60 * 1000 // повторное открытие приложения раньше — та же сессия (перезагрузка вкладки отказом не считается)
export const RESULT_MAX = 12000 // итог игры в хранилище и профиле — не длиннее (символов JSON)

const num = v => (Number.isFinite(Number(v)) && Number(v) > 0 ? Math.floor(Number(v)) : 0)
const RANK = { none: 0, offered: 1, playing: 1, played: 2, done: 3 }

export const emptyIntro = () => ({ v: 1, owner: null, step: 'none', declines: 0, offers: 0, visits: 0, lastVisitAt: 0, lastOfferAt: 0, lastDeclineAt: 0, playedAt: 0, doneAt: 0, result: null })

/** Итог игры для хранения: объект не длиннее RESULT_MAX, иначе null */
export function cleanResult(r) {
  if (!r || typeof r !== 'object' || Array.isArray(r)) return null
  try { const s = JSON.stringify(r); return s.length <= RESULT_MAX ? JSON.parse(s) : null } catch { return null }
}

/** Что угодно (хранилище, чужая версия) → состояние */
export function normalizeIntro(raw) {
  const e = emptyIntro()
  if (!raw || typeof raw !== 'object') return e
  const doneAt = num(raw.doneAt), playedAt = num(raw.playedAt) || doneAt
  const step = doneAt ? 'done' : STEPS.includes(raw.step) && raw.step !== 'done' ? (raw.step === 'played' || playedAt ? 'played' : raw.step) : 'none'
  return { ...e, owner: typeof raw.owner === 'string' && raw.owner ? raw.owner : null, step, declines: Math.min(99, num(raw.declines)), offers: num(raw.offers), visits: num(raw.visits), lastVisitAt: num(raw.lastVisitAt), lastOfferAt: num(raw.lastOfferAt), lastDeclineAt: num(raw.lastDeclineAt), playedAt: step === 'played' || step === 'done' ? playedAt : 0, doneAt, result: cleanResult(raw.result) }
}

/** Номер местного дня (по часам устройства) */
export function dayOf(ms) {
  const d = new Date(ms)
  return Math.round(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86400000)
}

const settled = s => s.step === 'played' || s.step === 'done'

/** Начало сессии приложения (один раз на открытие): счётчик посещений; приглашение или брошенная игра ПРОШЛОЙ сессии — это отказ («пришёл во вторую сессию, не сыграв» — замка больше нет) */
export function introVisit(state, now = Date.now()) {
  const s = normalizeIntro(state)
  if (s.lastVisitAt && now - s.lastVisitAt < SESSION_GAP_MS && now >= s.lastVisitAt) return { ...s, lastVisitAt: now }
  const next = { ...s, visits: s.visits + 1, lastVisitAt: now }
  if (s.step !== 'offered' && s.step !== 'playing') return next
  return { ...next, step: 'none', declines: s.declines + 1, lastDeclineAt: s.lastOfferAt || s.lastVisitAt || now }
}

/**
 * Что делать сейчас: { offer, lock, manual, story, reason }.
 *  offer — показать приглашение в ленте; lock — замок (только вместе с offer); manual — запуск по желанию возможен; story — игра сыграна, ждёт рассказа Пита во вкладке «Моя память» (этап 4).
 *  reason: null | 'done' | 'played' | 'not_ready' | 'existing' | 'manual' (отказов слишком много) | 'later' (рано предлагать снова).
 *  existing — действующий ученик; ready — { ok } проверки «игра собирается» (null — ещё не знаем: ни приглашения, ни замка).
 */
export function introDecision(state, { now = Date.now(), existing = false, ready = null } = {}) {
  const s = normalizeIntro(state)
  const can = ready?.ok === true
  const no = (reason, more = {}) => ({ offer: false, lock: false, manual: can, story: false, reason, ...more })
  if (s.step === 'done') return no('done')
  if (s.step === 'played') return no('played', { story: true, manual: false })
  if (!can) return no('not_ready', { manual: false })
  if (existing) return no('existing')
  if (s.declines >= MAX_DECLINES) return no('manual')
  if (s.declines > 0) {
    const due = dayOf(now) - dayOf(s.lastDeclineAt || now) >= OFFER_GAPS_DAYS[s.declines - 1]
    return due || s.step === 'offered' || s.step === 'playing' ? { offer: true, lock: false, manual: true, story: false, reason: null } : no('later')
  }
  return { offer: true, lock: true, manual: true, story: false, reason: null }
}

/** Приглашение показано (повторный вызов в той же сессии ничего не меняет) */
export function markOffered(state, now = Date.now()) {
  const s = normalizeIntro(state)
  if (settled(s) || s.step === 'offered' || s.step === 'playing') return s
  return { ...s, step: 'offered', offers: s.offers + 1, lastOfferAt: now }
}

/** «Не сейчас» */
export function markDeclined(state, now = Date.now()) {
  const s = normalizeIntro(state)
  if (settled(s)) return s
  return { ...s, step: 'none', declines: s.declines + 1, lastDeclineAt: now }
}

/** Игра началась (и по приглашению, и вручную) */
export function markPlaying(state, now = Date.now()) {
  const s = normalizeIntro(state)
  if (settled(s)) return s
  return { ...s, step: 'playing', lastOfferAt: s.lastOfferAt || now, offers: Math.max(1, s.offers) }
}

/** Игру бросили посреди: не продолжается — снова приглашение (в этой же сессии замок остаётся; в следующей это отказ, introVisit) */
export function markAborted(state) {
  const s = normalizeIntro(state)
  return s.step === 'playing' ? { ...s, step: 'offered' } : s
}

/** Игра сыграна до конца: result — итог (introOutcome), ждём рассказа во вкладке */
export function markPlayed(state, result = null, now = Date.now()) {
  const s = normalizeIntro(state)
  if (s.step === 'done') return s
  return { ...s, step: 'played', playedAt: s.playedAt || now, result: cleanResult(result) ?? s.result }
}

/** Знакомство пройдено (рассказ во вкладке досмотрен) */
export function markDone(state, now = Date.now()) {
  const s = normalizeIntro(state)
  if (s.step === 'done') return s
  return { ...s, step: 'done', playedAt: s.playedAt || now, doneAt: now }
}

/** Дополнить итог (этапы 4–5 отмечают: слова-ошибки положены в память, уровень учтён) */
export function patchResult(state, patch) {
  const s = normalizeIntro(state)
  const result = cleanResult({ ...(s.result ?? {}), ...(patch && typeof patch === 'object' ? patch : {}) })
  return result ? { ...s, result } : s
}

/**
 * Свести локальное состояние с профилем (перенос гостя при входе, второе устройство). «Пройдено» из профиля главнее локального: шаг, даты и итог — из профиля.
 * Иначе: шаг — у кого дальше (приглашение и «игра идёт» живут только на устройстве), счётчики и даты — по максимуму. Посещения — этого устройства. owner — чей теперь результат.
 */
export function mergeIntro(local, remote, owner = null) {
  const l = normalizeIntro(local), r = normalizeIntro(remote)
  const max = k => Math.max(l[k], r[k])
  const base = { ...l, owner: owner ?? l.owner, declines: max('declines'), offers: max('offers'), lastOfferAt: max('lastOfferAt'), lastDeclineAt: max('lastDeclineAt') }
  if (r.step === 'done') return { ...base, step: 'done', playedAt: r.playedAt, doneAt: r.doneAt, result: r.result ?? l.result }
  const far = RANK[r.step] > RANK[l.step] ? r : l
  if (RANK[far.step] < RANK.played) return { ...base, step: l.step, playedAt: 0, doneAt: 0, result: null }
  return { ...base, step: far.step, playedAt: far.playedAt, doneAt: far.doneAt, result: far.result ?? (far === l ? r.result : l.result) }
}

/** Локальное состояние есть что переносить в профиль (гость что-то сделал) */
export const hasProgress = state => { const s = normalizeIntro(state); return s.step !== 'none' || s.declines > 0 || s.offers > 0 }

const iso = ms => (ms > 0 ? new Date(ms).toISOString() : null)
const ms = v => { const t = v ? Date.parse(v) : NaN; return Number.isFinite(t) && t > 0 ? t : 0 }

/** Состояние → тело RPC set_intro_result (сервер сводит так же, как mergeIntro) */
export function toProfile(state) {
  const s = normalizeIntro(state)
  return { declines: s.declines, offered_at: iso(s.lastOfferAt), skipped_at: iso(s.lastDeclineAt), played_at: iso(s.playedAt), done_at: iso(s.doneAt), result: s.result }
}

/** Строка профиля (колонки intro_* или ответ RPC с теми же именами) → состояние; нет строки — пустое */
export function fromProfile(row) {
  if (!row || typeof row !== 'object') return emptyIntro()
  const doneAt = ms(row.intro_done_at), playedAt = ms(row.intro_played_at) || doneAt
  return normalizeIntro({ step: doneAt ? 'done' : playedAt ? 'played' : 'none', declines: row.intro_declines, offers: ms(row.intro_offered_at) ? 1 : 0, lastOfferAt: ms(row.intro_offered_at), lastDeclineAt: ms(row.intro_skipped_at), playedAt, doneAt, result: row.intro_result })
}

/** Действующий ученик: есть слова в памяти, начатые модули или пройденные уроки (этап 3 передаёт то, что у него загружено) */
export const isExistingLearner = ({ memory = [], startedIds = [], doneLessons = [] } = {}) => [memory, startedIds, doneLessons].some(x => (x?.size ?? x?.length ?? 0) > 0)

const store = () => { try { return globalThis.localStorage ?? null } catch { return null } }

/** Состояние с устройства (нет / битое — пустое) */
export function readIntro(storage = store()) {
  try { return normalizeIntro(JSON.parse(storage?.getItem(INTRO_KEY) ?? 'null')) } catch { return emptyIntro() }
}

/** Записать состояние на устройство. → записанное состояние */
export function writeIntro(state, storage = store()) {
  const s = normalizeIntro(state)
  try { storage?.setItem(INTRO_KEY, JSON.stringify(s)) } catch { /* хранилище недоступно — живём в памяти вкладки */ }
  return s
}
