// Запись игры «Встряхни память» в память ПОСЛЕ КАЖДОГО ЭТАПА (решение владельца 2026-12-02: брошенная игра не теряет сыгранное). Чистые функции + отправка.
//  • stageOf(running) — к какому этапу записи относится стадия: 'words' («Конвейер слов»: проходы A и B вместе), 'phrases' («Скажи»), 'boss' (Мия), 'final' (итог); прочее — null;
//  • capTap(outcomes, tap) — режим «Пальцами» шаг вверх не двигает: 'good' → 'hard' (тап по одной из трёх пилюль слишком легко угадать);
//  • stageDelta(sent, outcomes) — что слать сейчас: слова, которых ещё не слали, и слова, чей исход стал 'again' (лучший исход задним числом не шлём: шаг уже сдвинут);
//  • pushRaceStage — один запрос memory_game_stage (слова + XP + серия, повтор безопасен по ключу игры); гость, нет миграции или сбой сети — по-старому, по слову (raceMemory.pushRaceMemory, без XP).
import { pLog } from '../../shared/lib/debug.js'
import { sendGameStage } from '../../shared/api/gameStageApi.js'
import { pushRaceMemory } from './raceMemory.js'

const STAGES = { sprint: 'words', catch: 'words', phrases: 'phrases', boss: 'boss' }

export const stageOf = running => (running?.type === 'summary' ? 'final' : STAGES[running?.act] ?? null)

export function capTap(outcomes, tap) {
  if (!tap) return outcomes
  return Object.fromEntries(Object.entries(outcomes ?? {}).map(([k, o]) => [k, o.outcome === 'good' ? { ...o, outcome: 'hard', tap: true } : { ...o, tap: true }]))
}

export function stageDelta(sent, outcomes) {
  const out = {}
  for (const [k, o] of Object.entries(outcomes ?? {})) {
    const was = sent?.[k]
    if (!was || (was !== 'again' && o.outcome === 'again')) out[k] = o
  }
  return out
}

const itemOf = o => ({ word: o.word, outcome: o.outcome, events: { acc: o.acc, passes: o.passes, ...(o.tap ? { tap: true } : {}), ...(o.unknown ? { unknown: true } : {}) } })

/**
 * Записать этап: { gameId, stage, outcomes (только новое — stageDelta), lessonId } → { ok, server, xp, streak, capped, written }.
 * server: true — записал memory_game_stage (XP и серия настоящие); false — запасной путь по слову (XP нет).
 */
export async function pushRaceStage({ gameId, stage, outcomes, lessonId = null, send = sendGameStage, fallback = pushRaceMemory, log = pLog } = {}) {
  const list = Object.values(outcomes ?? {})
  if (!list.length) return { ok: true, server: false, xp: 0, streak: null, capped: false, written: 0 }
  let res = null
  try { res = await send({ gameId, stage, items: list.map(itemOf) }) } catch (e) { res = { ok: false, reason: `net (${e?.message ?? e})` } }
  if (res?.ok) {
    log(`[memory] этап «${stage}»: слов ${list.length}, записано ${res.written ?? 0}, XP +${res.xp ?? 0}${res.repeat ? ' (повтор — уже записан)' : ''}${res.streak ? ', день серии засчитан' : ''}`)
    return { ok: true, server: true, xp: res.repeat ? 0 : res.xp ?? 0, streak: res.streak ?? null, capped: (res.xp_today ?? 0) >= (res.xp_cap ?? Infinity), written: res.written ?? 0 }
  }
  if (res?.reason === 'vacation') { log(`[memory] этап «${stage}»: отпуск — игра в память не пишется`); return { ok: false, server: true, xp: 0, streak: null, capped: false, written: 0 } }
  log(`[memory] этап «${stage}»: общий запрос не прошёл (${res?.reason ?? 'ошибка'}) — пишу по слову, без XP`)
  const sum = await fallback({ outcomes, lessonId, log })
  return { ok: sum.failed === 0, server: false, xp: 0, streak: null, capped: false, written: sum.ok }
}
