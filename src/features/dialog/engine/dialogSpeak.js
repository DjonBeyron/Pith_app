// Реплики режиссёра: сказать строку из списка (по кругу) и вопрос хода. Общее для dialogDirector.js и dialogAid.js. Чистые функции.
import { pickLine } from './dialogLines.js'

/** Ход с целью: в нём звучит целевая фраза модуля или её перенос */
export const isGoalTurn = turn => (turn?.intents ?? []).some(i => i.target || i.transfer)

export function speak(s, out, who, kind, list, key) {
  const p = pickLine(list, key, s.memory, s.seed)
  s.memory = p.memory
  if (p.line) out.push({ who, kind, ...p.line })
  return !!p.line
}

export const askTurn = (s, out, turn, kind = 'ask') => speak(s, out, 'npc', kind, kind === 'ask' ? turn.ask : turn.rephrase?.length ? turn.rephrase : turn.ask, `${turn.id}:${kind}`)
