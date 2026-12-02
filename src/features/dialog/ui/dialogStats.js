// Настоящая статистика прохождения для разбора Пита в чате (владелец 2026-12-01: «что сказано неточно, что пропущено, сколько раз обращались к Питу за помощью»): считается по журналу
// разговора (dialogRun.log) и итогу режиссёра (summary) — без ощущений. Чистая функция; тексты из неё собирает dialogChatText.outroMessages.
// label хода — человеческое имя (turn.label у автора, иначе по роли) — чтобы в чате было «на вопросе про друзей», а не «ход taste».
const ROLE_LABEL = { warmup: 'про заказ', choice: 'про выбор', target: 'про твою фразу', transfer: 'про десерт', close: 'про счёт' }

export const turnLabel = (dialog, id) => { const t = dialog?.turns?.find(x => x.id === id); return t?.label || ROLE_LABEL[t?.role] || 'в диалоге' }

const isHelp = l => l.kind === 'help' || (l.kind === 'side' && l.intent === 'help')

/**
 * @returns {{ helps: number, helpTurns: string[], inexact: { turn: string, heard: string, missed: string[] }[], unclear: number, skipped: string[], omitted: string[],
 *   goals: { target: null | number, transfer: null | number } }} goals — уровень помощи (0 — сам) или null (фраза не прозвучала)
 */
export function buildStats(log = [], summary = {}, dialog = null) {
  const you = log.filter(l => l.who === 'you')
  const helps = you.filter(isHelp)
  const lab = id => turnLabel(dialog, id)
  const hit = role => { const h = (summary.targetHits ?? []).find(x => x.role === role); return h ? h.help : null }
  return {
    helps: helps.length,
    helpTurns: [...new Set(helps.map(h => h.turn))].map(lab),
    inexact: you.filter(l => l.kind === 'near').map(l => ({ turn: lab(l.turn), heard: l.text, missed: l.missed ?? [] })),
    unclear: you.filter(l => l.kind === 'none' || l.kind === 'silence').length,
    skipped: (summary.assisted ?? []).filter(a => a.forced).map(a => lab(a.turn)),
    omitted: [...new Set((summary.omitted ?? []).flatMap(o => o.words))],
    goals: { target: hit('target'), transfer: hit('transfer') },
  }
}
