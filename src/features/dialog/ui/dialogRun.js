// Ход прохождения диалога на экране: очередь реплик, которые сейчас звучат (Мия — в сцене, Пит — в кружке), и переходы режиссёра по
// событиям «ученик сказал» / «Пит, помоги» / «ещё раз». Чистый редьюсер без React — плеер (useDialogRun.js) только вызывает эти функции.
//   run = { game (состояние режиссёра), queue (реплики, которые сейчас идут по очереди), idx, npc (последняя реплика Мии — её показывает сцена),
//           npcKey (новая реплика Мии = новый ключ сцены), npcAt (какой idx у этой реплики), log (весь разговор для админа) }
// Фазы: speaking — идёт очередь реплик (панель микрофона уехала вниз), listening — ждём ученика, done — диалог закончен.
import { beginDialog, hear, askHelp, repeatAsk, idleNudge } from '../engine/dialogDirector.js'

const isNpc = l => l?.who === 'npc'

function applyGame(r, g, userEntry) {
  const queue = g.say
  const first = queue[0]
  return {
    ...r, game: g.state, queue, idx: 0,
    log: [...r.log, ...(userEntry ? [userEntry] : []), ...queue.map(l => ({ ...l }))],
    ...(isNpc(first) ? { npc: first, npcKey: r.npcKey + 1, npcAt: 0 } : {}),
  }
}

export function initialRun(dialog, opts) {
  return applyGame({ game: null, queue: [], idx: 0, npc: null, npcKey: 0, npcAt: 0, log: [] }, beginDialog(dialog, opts), null)
}

export function runPhase(r) {
  if (r.idx < r.queue.length) return 'speaking'
  return r.game.done ? 'done' : 'listening'
}

/** Реплика №at дозвучала (Мия закончила / вышло время кружка Пита). Повторный или чужой вызов игнорируется */
export function advance(r, at) {
  if (at !== r.idx || r.idx >= r.queue.length) return r
  const idx = r.idx + 1
  const next = r.queue[idx]
  return { ...r, idx, ...(isNpc(next) ? { npc: next, npcKey: r.npcKey + 1, npcAt: idx } : {}) }
}

/** Ученик сказал (heard — текст распознавания, «» — тишина). Принимается только пока ждём ответа */
export function onHeard(r, dialog, heard) {
  if (runPhase(r) !== 'listening') return r
  const g = hear(r.game, dialog, heard)
  return applyGame(r, g, { who: 'you', kind: g.judge.kind, intent: g.judge.intent?.id ?? g.judge.side ?? null, text: heard || '(тишина)', turn: r.game.turnId, ...(g.judge.near ? { missed: g.judge.near.missed } : {}) })
}

/** «Пит, помоги» */
export function onHelp(r, dialog) {
  if (runPhase(r) !== 'listening') return r
  return applyGame(r, askHelp(r.game, dialog), { who: 'you', kind: 'help', text: '(помощь Пита)', turn: r.game.turnId })
}

/** «Ещё раз»: переслушать вопрос Мии — бесплатно */
export function onRepeat(r, dialog) {
  if (runPhase(r) !== 'listening') return r
  return applyGame(r, repeatAsk(r.game, dialog), { who: 'you', kind: 'repeat', text: '(ещё раз)', turn: r.game.turnId })
}

/** Долгое молчание без попытки (таймер экрана): включить варианты ответа хода. Очередь реплик и журнал не меняются */
export function onIdle(r, dialog) {
  if (runPhase(r) !== 'listening' || r.game.nudged?.[r.game.turnId]) return r
  return { ...r, game: idleNudge(r.game, dialog).state }
}

/**
 * История чата с Питом за весь диалог: реплики Пита (подколка, подсказка) слева и просьбы ученика о помощи («Пит, помоги» кнопкой или голосом) справа.
 * @returns {{ side: 'pit' | 'me', text: string, kind?: string }[]}
 */
export function helpHistory(log) {
  const out = []
  for (const l of log) {
    if (l.who === 'coach') out.push({ side: 'pit', text: l.text, kind: l.kind, ...(l.silent ? { silent: true } : {}) })
    else if (l.who === 'you' && (l.kind === 'help' || (l.kind === 'side' && l.intent === 'help'))) out.push({ side: 'me', text: 'Пит, помоги', kind: 'help' })
  }
  return out
}
