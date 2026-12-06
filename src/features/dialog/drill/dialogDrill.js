// «Репетиция заказа» перед финалом-диалогом (владелец 2026-12-06): перед кафе — короткая игра «Встряхни память» со словами и фразами, которые пригодятся у Мии (в модуле их могло не быть).
// Материал — dialog.drill = { intro?: 'реплика Пита', items: [{ en: 'Large, | please', ru: 'большую, пожалуйста', blind?: true }] }: сначала слова, потом готовые ответы, потом фразы (порядок — авторский).
// Здесь: план игры (features/rehearsal/drillStages.js), память «репетиция пройдена» и итог по пунктам на устройстве — по нему сцена решает, показывать ли английский в подсказке сразу. Чистые функции + localStorage.
import { normText } from '../../player/modules/rotate-phone/wordLaneRecipe.js'

const KEY = 'pithy_dlg_drill_v1'
export const DRILL_TITLE = 'Репетиция заказа'
export const DRILL_TEXT = {
  intro: 'Перед кафе добавим несколько простых слов, без них пиццу не заказать. Это быстро',
  again: 'Репетицию можно повторить, а можно сразу идти в кафе',
  done: 'Готово, слова при тебе. Мия уже ждёт, идём в кафе?',
  quit: 'Репетиция не закончена. Пройди её до конца, и кафе откроется',
  card: 'Слова и фразы для кафе, около минуты',
  locked: 'Откроется после репетиции',
}

/** Материал репетиции диалога или null */
export function drillOf(dialog) {
  const items = (Array.isArray(dialog?.drill?.items) ? dialog.drill.items : []).filter(it => String(it?.en ?? '').trim())
  return items.length ? { intro: String(dialog.drill.intro ?? '').trim() || DRILL_TEXT.intro, items } : null
}

/** План игры (сырой: его нормализует rehearsalPlan.normalizePlan). Память слов и XP игра по нему не пишет (source 'sim') */
export const drillPlan = dialog => {
  const d = drillOf(dialog)
  return d ? { phrase: 'Репетиция | заказа', translation: 'слова при тебе — можно в кафе', lang: 'en-US', source: 'sim', seed: `drill-${dialog.id ?? ''}`, drill: d.items } : null
}

const readAll = () => { try { return JSON.parse(localStorage.getItem(KEY) || '{}') || {} } catch { return {} } }

/** Что известно о репетиции этого диалога на устройстве: { done, items: { ключ: 'self' | 'helped' | 'none' } } */
export function readDrill(id) {
  const r = readAll()[id ?? '']
  return { done: !!r?.done, items: r?.items && typeof r.items === 'object' ? r.items : {} }
}

/** Репетиция пройдена: запомнить итог пунктов (результат игры — drillStages.drillOutcome) */
export function saveDrill(id, items) {
  const all = readAll()
  all[id ?? ''] = { done: true, items: Object.fromEntries((items ?? []).map(x => [x.key, x.result])) }
  try { localStorage.setItem(KEY, JSON.stringify(all)) } catch { /* приватный режим: репетицию предложат снова */ }
}

/** Ответ сказан в репетиции САМ (с первого раза): в сцене его английский текст в подсказке сначала скрыт */
export const knownInDrill = (state, text) => state?.items?.[normText(text)] === 'self'
