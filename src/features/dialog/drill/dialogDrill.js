// «Репетиция заказа» перед финалом-диалогом (владелец 2026-12-06): перед кафе — короткая игра «Встряхни память» со словами и фразами, которые пригодятся у Мии (в модуле их могло не быть).
// Материал — dialog.drill = { intro?: 'реплика Пита', items: [{ en: 'Large, | please', ru: 'большую, пожалуйста', blind?: true }] }: сначала слова, потом готовые ответы, потом фразы (порядок — авторский).
// Здесь: план игры (гонка, features/pitrace), список озвучки для неё, память «репетиция пройдена» и итог по пунктам на устройстве — по нему сцена решает, показывать ли английский в подсказке сразу. Чистые функции + localStorage.
import { normText } from '../../player/modules/rotate-phone/wordLaneRecipe.js'
import { outcomesOf } from '../../pitrace/raceMemory.js'
import { wordKey } from '../../../shared/lib/wordAudio/wordKey.js'
import { raceTexts } from '../../pitrace/raceTexts.js'
import { transTexts, transKey } from '../../pitrace/raceTrans.js'
import { phrasesOf } from '../../pitrace/racePhraseData.js'
import { phraseWordKey } from '../../pitrace/racePhraseAudio.js'

const KEY = 'pithy_dlg_drill_v1'
export const DRILL_TITLE = 'Репетиция заказа'
export const DRILL_TEXT = {
  intro: 'Перед кафе добавим несколько простых слов, без них пиццу не заказать. Это быстро',
  again: 'Репетицию можно повторить, а можно сразу идти в кафе',
  done: 'Готово, слова при тебе. Мия уже ждёт, идём в кафе?',
  quit: 'Репетиция не закончена. Пройди её до конца, и кафе откроется',
  card: 'Слова и фразы для кафе, пара минут',
  locked: 'Откроется после репетиции',
}

export const LEADS = ['как сказать', 'а что значит', 'а как перевести'] // вводные Пита перед словом, по кругу (владелец 2026-12-07: «для живости разные»); звучат одной записью со словом: «как сказать большая»

/** Материал репетиции диалога или null */
export function drillOf(dialog) {
  const items = (Array.isArray(dialog?.drill?.items) ? dialog.drill.items : []).filter(it => String(it?.en ?? '').trim())
  return items.length ? { intro: String(dialog.drill.intro ?? '').trim(), items } : null // intro пуст — отдельной реплики перед карточкой нет: о разминке говорит кружок Пита (dialog.intro)
}

const textOf = it => String(it?.en ?? '').split('|').map(x => x.trim()).filter(Boolean).join(' ')
const isWord = it => normText(textOf(it)).split(' ').length === 1
const uniqBy = (list, keyOf) => { const seen = new Set(); return list.filter(x => { const k = keyOf(x); if (!k || seen.has(k)) return false; seen.add(k); return true }) }

/**
 * План игры — АКТУАЛЬНАЯ «Встряхнём память» («Гонка с Питом», features/pitrace; владелец 2026-12-07: «дорожки выглядят иначе, внизу нет кнопки микрофона» — раньше репетиция шла на
 * старом конвейере «Повтори за диктором»). Сырой план гонки (его нормализует rehearsalPlan.normalizePlan): слова пунктов — «Конвейер слов» (только проход A: перевод → слово; режим drill — без прохода B и без Мии, noMia),
 * фразы пунктов — этап «Скажи» (нужно ≥ 3 разных фраз, racePhraseData.hasPhrases). Опорная фраза плана — последняя фраза списка (целевая конструкция). starter + exam: [] — чужих слов
 * и экзамена Мии нет; память слов и XP игра не пишет (memoryWrite: false). Пункт blind отдельного смысла не имеет: «Скажи» и так идёт от перевода.
 */
export const drillPlan = dialog => {
  const d = drillOf(dialog)
  if (!d) return null
  const words = uniqBy(d.items.filter(isWord), it => normText(textOf(it))).map((it, i) => ({ text: textOf(it), translation: String(it.ru ?? '').trim(), level: 1, say: `${LEADS[i % LEADS.length]} ${String(it.ru ?? '').trim()}` }))
  const phraseItems = uniqBy(d.items.filter(it => !isWord(it)), it => normText(textOf(it)))
  const cardOf = w => words.find(x => normText(x.text) === normText(w))
  const phrases = phraseItems.map(it => ({ id: `drill-${normText(textOf(it))}`, text: textOf(it), key: normText(textOf(it)), ru: String(it.cue ?? '').trim() || String(it.ru ?? '').trim(), ...(String(it.ask ?? '').trim() ? { ask: String(it.ask).trim(), askRu: String(it.askRu ?? '').trim() } : {}), own: true, level: 1, audio: null, words: textOf(it).split(/\s+/).map(cardOf).filter(Boolean) }))
  const base = phraseItems.at(-1) ?? d.items[0]
  return {
    phrase: String(base.en).trim(), translation: String(base.ru ?? '').trim(), lang: 'en-US', source: 'node', seed: `drill-${dialog.id ?? ''}`,
    game: 'race', round: 'drill', noMia: true, starter: true, exam: [], memoryWrite: false, words: words.slice(0, 8), extraWords: words.slice(8), phrases,
  }
}

/** Итог игры (raceSim.reportRace) → пункты репетиции [{ key, ru, result }]: 'self' — слово / фраза дались чисто, 'helped' — с промахом, 'none' — не прозвучали */
export function drillItems(dialog, res, outcomes = outcomesOf) {
  const byWord = outcomes(res)
  const byPhrase = new Map((res?.phrases ?? []).map(p => [normText(p.text), p]))
  return (drillOf(dialog)?.items ?? []).map(it => {
    const key = normText(textOf(it))
    const w = byWord[wordKey(textOf(it))], p = byPhrase.get(key)
    const result = isWord(it) ? (w?.outcome === 'good' ? 'self' : w?.outcome === 'hard' ? 'helped' : 'none') : p ? (p.weak ? 'helped' : 'self') : 'none'
    return { key, ru: it.ru, result }
  })
}

/**
 * Что озвучить для игры в библиотеке слов (word_audio), чтобы Пит не молчал: [{ key, text, kind }] — kind 'en' слово по-английски (и каждое слово фраз: по ним Пит читает фразу),
 * 'ru' перевод слова и смысл фразы (ключ ru:…, Пит говорит его перед пилюлей), 'whole' фраза целиком (ключ phrase:…). plan — нормализованный план (normalizePlan(drillPlan(dialog)))
 */
export function drillVoiceRows(plan) {
  if (!plan) return []
  const rows = [
    ...raceTexts(plan).map(text => ({ key: wordKey(text), text, kind: 'en' })),
    ...transTexts(plan).map(text => ({ key: transKey(text), text, kind: 'ru' })),
    ...phrasesOf(plan).map(p => ({ key: phraseWordKey(p), text: p.text, kind: 'whole' })),
  ]
  return uniqBy(rows.filter(r => r.key), r => r.key)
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
