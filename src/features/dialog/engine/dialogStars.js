// Три звезды сцены (простая схема, владелец 2026-12-24). Независимые причины, но без первой остальные не даются:
//   1 — дошёл до конца: разговор с Мией закончен, заказ забран;
//   2 — принёс то, что просил Пит: все задания списка (engine/dialogBrief.js) выполнены и ничего лишнего не куплено;
//       у финала без списка — главная фраза (target) прозвучала без готового образца Пита;
//   3 — справился сам: ответов «по образцу» (готовая фраза-пилюля была на экране или образец продиктовал Пит) не больше HINTS_ALLOWED.
// Перевод реплики Мии и тап по слову подсказкой не считаются. В самой сцене звёзд не видно: Пит пишет о них после кафе (ui/dialogStarsText.js).
// Этот же счёт (hints) идёт в карточку-итог, выбор прощального кружка, на сервер (билет, «Чистый финал») и в экран итога (ui/useDialogEnd.hintsOf). dialogHints.lightsInfo — только аналитика. Чистые функции.
import { MAX_LEVEL } from './dialogHints.js'
import { briefSteps } from './dialogBrief.js'

export const STAR_COUNT = 3

// Значения по умолчанию, которые можно поменять здесь (владелец их ещё не подтверждал)
export const HINTS_ALLOWED = 1 // сколько ответов «по образцу» за разговор ещё не отнимают третью звезду
export const HINT_SOURCES = { pills: true, pitModel: true } // что считается подсказкой: ответ при пилюлях на экране; образец, продиктованный Питом после неудач
export const NO_BRIEF_STAR2 = 'target' // вторая звезда без списка заданий: 'target' — главная фраза без образца Пита; 'done' — просто за пройденную сцену

/** Сколько ходов пройдено «по образцу» (ход считается один раз) */
export function hintsUsed(state) {
  const pills = HINT_SOURCES.pills ? state.sampled ?? [] : []
  const model = HINT_SOURCES.pitModel ? (state.assisted ?? []).filter(a => a.forced).map(a => a.turn) : []
  return new Set([...pills, ...model]).size
}

/** Куплено то, чего нет среди заданий списка (ответы с пометкой buy) */
function hasExtras(dialog, got) {
  const steps = dialog?.scene?.brief?.steps ?? []
  const asked = id => steps.some(s => s.got?.includes(id) || (!!s.turn && id.startsWith(`${s.turn}-`)))
  const buys = new Set((dialog?.turns ?? []).flatMap(t => t.intents ?? []).filter(i => i.buy).map(i => i.id))
  return got.some(id => buys.has(id) && !asked(id))
}

/** Чего не хватило для второй звезды: null | 'tasks' | 'extras' | 'both' | 'target'; brief — был ли список заданий */
function second(state, dialog) {
  const got = state.got ?? []
  const steps = briefSteps(dialog, got, state.turnId, true, true) // сцена окончена — пицца уже у ученика
  if (steps) {
    const tasks = !steps.every(s => s.done), extras = hasExtras(dialog, got)
    return { brief: true, missed: tasks && extras ? 'both' : tasks ? 'tasks' : extras ? 'extras' : null }
  }
  const hasTarget = (dialog?.turns ?? []).some(t => (t.intents ?? []).some(i => i.target))
  const said = (state.targetHits ?? []).some(h => h.role === 'target' && h.help < MAX_LEVEL)
  const wish = dialog?.wish?.intents ?? []
  const byMia = (state.chosen ?? []).some(id => wish.includes(id)) && !got.some(id => wish.includes(id)) // просьбу «исполнил» только выбор Мии
  return { brief: false, missed: NO_BRIEF_STAR2 === 'target' && hasTarget && !said ? 'target' : byMia ? 'tasks' : null }
}

export function starsInfo(state, dialog) {
  const done = !!state.done
  const { brief, missed } = second(state, dialog)
  const hints = hintsUsed(state)
  const list = [done, done && !missed, done && hints <= HINTS_ALLOWED]
  return { list, count: list.filter(Boolean).length, total: STAR_COUNT, brief, missed, hints }
}
