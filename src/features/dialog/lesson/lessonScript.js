// Сценарий «урока с Питом» (репетиция перед кафе; владелец 2026-12-09). Чистые функции: приведение dialog.lesson к виду, раскладка шагов в «доли» (beats), список реплик для озвучки.
// Шаг: { id, bridge: [рус. реплики Пита перед шагом], ask: { text, ru, rate?, hidden? (быстро и невнятно: сверху не печатается), silent? (голосом не звучит: только показать — сразу с переводом и ДО подводки) }, mean (смысл фразы голосом),
//   pills: [{ en, ru }], lead (перед своим примером), pick (номер пилюли Пита), turn («теперь ты»), afterPick: { 'ответ ученика': реплика }, after: [рус. реплики после ответа],
//   reply: { text, ru, mean?, rate? } (ответ бариста голосом Пита), keep (фраза сверху остаётся следующему шагу), quick (входит во второй проход), solo (без примера Пита: ученик сразу говорит сам) }.
// key — ключевая фраза модуля («I'm trying to»): в репетиции подсвечена особым цветом в пилюлях и фразе сверху (keyPhrase.js); нет поля — подсветки нет.
// tries — зачины Пита после касания пилюли («попробуй сказать», по кругу); quick: { ask, intro, outro } — второй проход: вопрос кафе текстом, Пит сам не говорит.
// Перед вторым проходом — развилка (владелец 2026-12-17): Пит говорит ask, а пилюлями — выбор касанием: «Пройти ещё раз» (второй проход) или «Сразу в кафе» (репетиция кончается, сразу переход в кафе).
// Смысл своей пилюли Пит говорит сам: «это значит, …» — метки по кругу (MARKS). Ключ озвучки — lessonKey(text): отдельно от реплик Мии с тем же текстом (их говорит Пит своим голосом).
import { voiceKey, spokenText } from '../dialogVoiceKey.js'

export const FORK = { ask: 'вот и весь разговор. пройдём его ещё раз, уже без моих объяснений, или сразу в кафе?', again: { en: 'Пройти ещё раз', ru: 'уже без объяснений' }, cafe: { en: 'Сразу в кафе', ru: 'заказать пиццу' } }
const OLD_ASK = 'вот и весь разговор. а теперь пройдём его ещё раз, уже без моих объяснений' // прежнее начало второго прохода: в сохранённых уроках его заменяет развилка
export const MARKS = ['это значит', 'это переводится как', 'по-русски это']
export const lessonKey = text => voiceKey(`урок: ${spokenText(text)}`)
const str = v => (typeof v === 'string' ? v.trim() : '')
const list = v => (Array.isArray(v) ? v.map(str).filter(Boolean) : str(v) ? [str(v)] : [])
const line = v => (v && str(v.text) ? { text: str(v.text), ru: str(v.ru), ...(v.rate > 0 && v.rate !== 1 ? { rate: v.rate } : {}), ...(v.hidden ? { hidden: true } : {}), ...(v.silent ? { silent: true } : {}), ...(str(v.mean) ? { mean: str(v.mean) } : {}) } : null)

/** dialog.lesson → приведённый урок | null (нет шагов с пилюлями) */
export function lessonOf(dialog) {
  const raw = dialog?.lesson
  const steps = (Array.isArray(raw?.steps) ? raw.steps : []).map((s, i) => {
    const pills = (Array.isArray(s?.pills) ? s.pills : []).map(p => ({ en: str(p?.en), ru: str(p?.ru) })).filter(p => p.en)
    if (!pills.length) return null
    return {
      id: str(s.id) || `s${i}`, bridge: list(s.bridge), ask: line(s.ask), mean: str(s.mean), pills, lead: str(s.lead), pick: Math.min(pills.length - 1, Math.max(0, Number(s.pick) || 0)),
      turn: str(s.turn), afterPick: s.afterPick && typeof s.afterPick === 'object' ? s.afterPick : {}, after: list(s.after), reply: line(s.reply), keep: !!s.keep, quick: !!s.quick, solo: !!s.solo,
    }
  }).filter(Boolean)
  if (!steps.length) return null
  const q = raw.quick && steps.some(s => s.quick) ? { ask: str(raw.quick.ask) || FORK.ask, intro: list(raw.quick.intro).filter(t => t !== OLD_ASK), rate: raw.quick.rate > 0 ? raw.quick.rate : 1.15, outro: str(raw.quick.outro) } : null
  return { intro: list(raw.intro), key: str(raw.key), noTap: str(raw.noTap), tries: list(raw.tries), steps, quick: q }
}

/** Смысл пилюли голосом: «это значит, привет» (метка по номеру шага — не одна и та же подряд) */
export const pillMean = (pill, n = 0) => (pill?.ru ? `${MARKS[n % MARKS.length]}, ${pill.ru}` : '')

/**
 * Урок → доли по порядку. Виды: say (рус. реплика Пита), ask (фраза кафе сверху + голос), mean (смысл: перевод под фразой + голос), pills (пилюли съезжают и встают),
 * demo (Пит говорит свою пилюлю), you (ход ученика), fork (развилка: ещё раз или в кафе), reply (ответ бариста сверху), leave (шаг кончился: фраза сверху убирается; пилюли уехали сразу после ответа), quick (ход быстрого прогона), end.
 */
export function lessonBeats(lesson) {
  const out = []
  const say = (text, extra = {}) => { if (text) out.push({ t: 'say', text, ...extra }) }
  lesson.intro.forEach(t => say(t))
  lesson.steps.forEach((s, n) => {
    if (s.ask?.silent) out.push({ t: 'ask', step: s.id, ...s.ask }) // фраза без голоса (Пит называет её сам в подводке) встаёт ДО его слов: говорит о фразе — она уже на экране (владелец 2026-12-10)
    s.bridge.forEach(t => say(t))
    if (s.ask && !s.ask.silent) out.push({ t: 'ask', step: s.id, ...s.ask })
    if (s.mean) out.push({ t: 'mean', step: s.id, text: s.mean, ru: s.ask?.ru ?? '' })
    out.push({ t: 'pills', step: s.id, pills: s.pills })
    if (!s.solo) { say(s.lead); out.push({ t: 'demo', step: s.id, index: s.pick, text: s.pills[s.pick].en, mean: pillMean(s.pills[s.pick], n) }) } // solo — без примера Пита: ученик сразу сам
    say(s.turn, { reset: true })
    out.push({ t: 'you', step: s.id, afterPick: s.afterPick, keep: s.keep })
    s.after.forEach(t => say(t))
    if (s.reply) { out.push({ t: 'reply', step: s.id, ...s.reply }); if (s.reply.mean) out.push({ t: 'mean', step: s.id, text: s.reply.mean, ru: s.reply.ru }) }
    out.push({ t: 'leave', step: s.id, keep: s.keep })
  })
  if (lesson.quick) {
    out.push({ t: 'fork', text: lesson.quick.ask, pills: [{ ...FORK.again, go: 'again' }, { ...FORK.cafe, go: 'cafe' }] })
    lesson.quick.intro.forEach(t => say(t))
    lesson.steps.filter(s => s.quick && s.ask).forEach((s, k, all) => out.push({ t: 'quick', step: s.id, text: s.ask.text, ru: s.ask.ru, pills: s.pills, last: k === all.length - 1 }))
    say(lesson.quick.outro)
  }
  out.push({ t: 'end' })
  return out
}

/** Все реплики урока для озвучки голосом Пита: [{ key, text, who: 'pit' }], без повторов */
export function lessonVoiceLines(dialog) {
  const lesson = lessonOf(dialog)
  if (!lesson) return []
  const seen = new Map()
  const add = text => { const t = spokenText(text); if (t && !seen.has(lessonKey(t))) seen.set(lessonKey(t), { key: lessonKey(t), text: t, who: 'pit' }) }
  add(lesson.noTap)
  lesson.tries.forEach(add) // «попробуй сказать» перед фразой выбранной пилюли
  for (const b of lessonBeats(lesson)) {
    if (b.t === 'say' || b.t === 'mean' || b.t === 'reply' || b.t === 'fork') add(b.text)
    if (b.t === 'ask' && !b.silent) add(b.text)
    if (b.t === 'demo') add(b.mean)
    if (b.t === 'pills') b.pills.forEach(p => add(p.en))
    if (b.t === 'you') Object.values(b.afterPick).forEach(add)
  }
  return [...seen.values()]
}
