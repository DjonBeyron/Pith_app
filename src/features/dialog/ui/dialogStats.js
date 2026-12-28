// Настоящая статистика прохождения для разбора Пита в чате (владелец 2026-12-01: «что сказано неточно, что пропущено, сколько раз обращались к Питу за помощью»): считается по журналу
// разговора (dialogRun.log) и итогу режиссёра (summary) — без ощущений. Чистая функция; тексты из неё собирает dialogChatText.outroMessages.
// label хода — человеческое имя (turn.label у автора, иначе по роли) — чтобы в чате было «на вопросе про друзей», а не «ход taste».
const ROLE_LABEL = { warmup: 'в начале разговора', choice: 'на вопросе с выбором', target: 'на главной фразе', transfer: 'на похожем вопросе', close: 'в конце разговора' } // без слов про заказ и десерт: финал может быть о чём угодно; линтер просит дать ходу свою подпись

export const turnLabel = (dialog, id) => { const t = dialog?.turns?.find(x => x.id === id); return t?.label || ROLE_LABEL[t?.role] || 'в разговоре' }


const isHelp = l => l.kind === 'help' || (l.kind === 'side' && l.intent === 'help')

/**
 * @returns {{ said: string[], helps: number, helpTurns: string[], inexact: { turn: string, heard: string, missed: string[] }[], unclear: number, skipped: string[], omitted: string[], gaps: { turn: string, heard: string, words: { w: string, miss: boolean }[] }[],
 *   goals: { target: null | number, transfer: null | number } }} goals — уровень помощи (0 — сам) или null (фраза не прозвучала)
 */
export function buildStats(log = [], summary = {}, dialog = null) {
  const you = log.filter(l => l.who === 'you')
  const helps = you.filter(isHelp)
  const lab = id => turnLabel(dialog, id)
  const hit = role => { const h = (summary.targetHits ?? []).find(x => x.role === role); return h ? h.help : null }
  return {
    said: [...new Set(you.filter(l => l.kind === 'intent').map(l => l.text))], // ВСЁ, что Мия поняла, — словами ученика (владелец 2026-12-18: «всё, что прозвучало»; раньше — четыре самые длинные фразы)
    saidRu: Object.fromEntries(you.filter(l => l.kind === 'intent' && l.ru).map(l => [l.text, l.ru])), // перевод ответа (intent.ru) по сказанному тексту
    helps: helps.length,
    helpTurns: [...new Set(helps.map(h => h.turn))].map(lab),
    inexact: you.filter(l => l.kind === 'near').map(l => ({ turn: lab(l.turn), heard: l.text, missed: l.missed ?? [] })),
    gaps: you.filter(l => l.gaps?.length).map(l => ({ turn: lab(l.turn), heard: l.text, words: l.gaps, ru: l.ru ?? '' })), // что из эталонной фразы не прозвучало (по каждой реплике)
    order: you.filter(l => l.order).map(l => ({ heard: l.text, right: l.order, ru: l.ru ?? '' })), // слова те же, порядок не тот: ответ принят, но в сводке показано, как надо (владелец 2026-12-18)
    spoken: you.filter(l => (l.kind === 'intent' || l.kind === 'near') && l.text).map(l => l.text), // всё, что ученик сказал по делу — по этим текстам разбор отмечает слова модуля
    unclear: you.filter(l => l.kind === 'none' || l.kind === 'silence').length,
    skipped: (summary.assisted ?? []).filter(a => a.forced).map(a => lab(a.turn)),
    omitted: [...new Set((summary.omitted ?? []).flatMap(o => o.words))],
    goals: { target: hit('target'), transfer: hit('transfer') },
  }
}
