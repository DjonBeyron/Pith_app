import { viewSession } from './viewSession.js'
import { sendGameStage } from './gameStageApi.js'
import { dbg } from '../lib/debug.js'

// Очередь этапов игры «Встряхни память», которые не ушли на сервер из-за сети (решение владельца 2026-12-28): этап
// { gameId, stage, items } ждёт в localStorage и досылается при следующем входе во вкладку «Моя память»
// (LearnTab → flushGameStageQueue). Двойной записи нет: сервер (memory_game_stage) этап с тем же ключом игры
// второй раз не пишет — даже если первый запрос дошёл, а ответ потерялся. Запись принадлежит аккаунту (uid):
// чужую не шлём. Срок — 2 дня: позже результат устарел (сервер посчитал бы его сегодняшним повторением).
// Гостю очередь не нужна — его память локальная.
export const QUEUE_KEY = 'pithy_game_stage_queue_v1'
export const QUEUE_TTL_MS = 2 * 24 * 60 * 60 * 1000
const MAX = 20

const read = store => { try { const v = JSON.parse(store?.getItem(QUEUE_KEY) ?? '[]'); return Array.isArray(v) ? v : [] } catch { return [] } }
const write = (store, list) => { try { if (list.length) store?.setItem(QUEUE_KEY, JSON.stringify(list)); else store?.removeItem(QUEUE_KEY) } catch { /* хранилище недоступно — этап потерян, как раньше */ } }
const fresh = (e, now) => e && e.uid && e.gameId && e.stage && Array.isArray(e.items) && now - (e.at ?? 0) < QUEUE_TTL_MS
const uidOf = async session => { try { return (await session())?.user?.id ?? null } catch { return null } }

/** Отложить этап. → true — лежит в очереди */
export async function queueGameStage({ gameId, stage, items }, { store = globalThis.localStorage, now = Date.now(), session = viewSession } = {}) {
  const uid = await uidOf(session)
  if (!uid || !gameId || !stage || !items?.length) return false
  const list = read(store).filter(e => fresh(e, now))
  if (!list.some(e => e.uid === uid && e.gameId === gameId && e.stage === stage)) list.push({ uid, gameId, stage, items, at: now })
  write(store, list.slice(-MAX))
  return true
}

let busy = null

/** Дослать отложенное. → { sent, left } (sent — этапов ушло, left — осталось ждать) */
export function flushGameStageQueue({ store = globalThis.localStorage, now = Date.now(), session = viewSession, send = sendGameStage } = {}) {
  busy ??= (async () => {
    const all = read(store).filter(e => fresh(e, now))
    if (!all.length) { write(store, all); return { sent: 0, left: 0 } }
    const uid = await uidOf(session)
    let sent = 0, stop = false
    const keep = []
    for (const e of all) {
      if (e.uid !== uid || stop) { keep.push(e); continue }
      let res = null
      try { res = await send({ gameId: e.gameId, stage: e.stage, items: e.items }) } catch { res = { ok: false, reason: 'net' } }
      if (res?.ok) sent++
      else if (res?.reason === 'net') { keep.push(e); stop = true } // сети всё ещё нет — остальное тоже подождёт
      // прочие отказы (отпуск, ошибка сервера) — этап снимается: повтор ничего не изменит
    }
    write(store, keep)
    if (sent) dbg(`[MEMORY] очередь игры: дослано этапов ${sent}, ждёт ${keep.length}`)
    return { sent, left: keep.length }
  })().finally(() => { busy = null })
  return busy
}
