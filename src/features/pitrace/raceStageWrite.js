// Запись игры «Встряхнём память» в память ПОСЛЕ КАЖДОГО ЭТАПА (решение владельца 2026-12-02: брошенная игра не теряет сыгранное). Чистые функции + отправка.
//  • stageOf(running) — к какому этапу записи относится стадия: 'words' («Конвейер слов»: проходы A и B вместе), 'phrases' («Скажи»), 'boss' (Мия), 'final' (итог); прочее — null;
//  • capTap(outcomes, tap) — режим «Пальцами» шаг вверх не двигает: 'good' → 'hard' (тап по одной из трёх пилюль слишком легко угадать);
//  • stageDelta(sent, outcomes) — что слать сейчас: слова, которых ещё не слали, и слова, чей исход стал 'again' (лучший исход задним числом не шлём: шаг уже сдвинут);
//  • examOutcomes / withoutExam — экзамен Мии пишет свои слова сам (по зоне шкалы), до него они в память не идут;
//  • pushRaceStage — один запрос memory_game_stage (слова + XP + серия, повтор безопасен по ключу игры); гость, нет миграции или сбой сети — по-старому, по слову (raceMemory.pushRaceMemory, без XP);
//    с параметром queue сбой сети (reason 'net…') не идёт по слову, а откладывается в очередь на досылку (shared/api/gameStageQueue.js).
import { pLog } from '../../shared/lib/debug.js'
import { sendGameStage } from '../../shared/api/gameStageApi.js'
import { pushRaceMemory } from './raceMemory.js'
import { wordKey } from '../../shared/lib/wordAudio/wordKey.js'
import { examOutcome } from './boss/examNorm.js'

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

const itemOf = o => ({ word: o.word, outcome: o.outcome, events: o.exam ? { exam: true, zone: o.zone } : { acc: o.acc, passes: o.passes, ...(o.tap ? { tap: true } : {}), ...(o.unknown ? { unknown: true } : {}) } })

/**
 * Исходы экзамена Мии для памяти (решение владельца 2026-12-02): m — состояние машины Мии (boss/bossMia.js: total, won, zones по номеру слова в общем счёте), stages — стадии игры (слова блоков boss и boss2).
 * Верно в зелёной зоне — good (усвоенное слово, которому пора, уходит в постоянную память), верно медленнее — hard (остаётся на ступени), не названо — again. Экзамена не было — {}.
 */
export function examOutcomes(m, stages) {
  if (!(m?.total > 0)) return {}
  const out = {}
  for (const st of (stages ?? []).filter(x => x.sid === 'boss' || x.sid === 'boss2')) {
    (st.words ?? []).forEach((w, i) => {
      const gi = i + (st.offset ?? 0), k = wordKey(w?.text)
      if (!k || gi >= m.total) return
      const ok = !!m.won?.[gi], zone = ok ? m.zones?.[gi] ?? 'fast' : null
      out[k] = { word: k, outcome: examOutcome({ ok, zone }), exam: true, zone }
    })
  }
  return out
}

/** Слова экзамена до экзамена в память не идут: фраза «Скажи» с таким словом его не оценивает */
export function withoutExam(outcomes, plan) {
  const held = new Set((plan?.exam ?? []).map(w => wordKey(w.text)))
  return held.size ? Object.fromEntries(Object.entries(outcomes ?? {}).filter(([k]) => !held.has(k))) : outcomes
}

/**
 * Записать этап: { gameId, stage, outcomes (только новое — stageDelta), lessonId } → { ok, server, xp, streak, capped, written }.
 * server: true — записал memory_game_stage (XP и серия настоящие); false — запасной путь по слову (XP нет).
 */
export async function pushRaceStage({ gameId, stage, outcomes, lessonId = null, send = sendGameStage, fallback = pushRaceMemory, log = pLog, queue = null } = {}) { // queue({ gameId, stage, items }) — куда отложить этап без сети (по умолчанию нет: по слову, как раньше)
  const list = Object.values(outcomes ?? {})
  if (!list.length) return { ok: true, server: false, xp: 0, streak: null, capped: false, written: 0 }
  let res = null
  try { res = await send({ gameId, stage, items: list.map(itemOf) }) } catch (e) { res = { ok: false, reason: `net (${e?.message ?? e})` } }
  if (res?.ok) {
    log(`[memory] этап «${stage}»: слов ${list.length}, записано ${res.written ?? 0}, XP +${res.xp ?? 0}${res.repeat ? ' (повтор — уже записан)' : ''}${res.streak ? ', день серии засчитан' : ''}`)
    return { ok: true, server: true, xp: res.repeat ? 0 : res.xp ?? 0, streak: res.streak ?? null, capped: (res.xp_today ?? 0) >= (res.xp_cap ?? Infinity), written: res.written ?? 0 }
  }
  if (res?.reason === 'vacation') { log(`[memory] этап «${stage}»: отпуск — игра в память не пишется`); return { ok: false, server: true, xp: 0, streak: null, capped: false, written: 0 } }
  if (queue && String(res?.reason ?? '').startsWith('net')) { // сети нет: по слову тоже не уйдёт — этап ждёт в очереди и досылается при входе в «Мою память» (ключ игры не даст записать дважды)
    queue({ gameId, stage, items: list.map(itemOf) })
    log(`[memory] этап «${stage}»: нет сети — слов ${list.length} отложено, допишется при следующем входе в «Мою память»`)
    return { ok: false, server: false, queued: true, xp: 0, streak: null, capped: false, written: 0 }
  }
  log(`[memory] этап «${stage}»: общий запрос не прошёл (${res?.reason ?? 'ошибка'}) — пишу по слову, без XP`)
  const sum = await fallback({ outcomes, lessonId, log })
  return { ok: sum.failed === 0, server: false, xp: 0, streak: null, capped: false, written: sum.ok }
}
