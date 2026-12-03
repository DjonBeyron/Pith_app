// Сообщения Пита в обычном чате ВОКРУГ сцены (владелец 2026-12-01): ПЕРЕД кафе — нормальный диалог с видео-кружком Пита, текстом, голосовым и картинкой-схемой правил, по очереди, не шквалом;
// ПОСЛЕ кафе — Пит возвращается в чат и разбирает пройденное по НАСТОЯЩЕЙ статистике (dialogStats.js): сколько раз обращались за помощью, что вышло неточно, что пропущено. Всё по-русски (английский —
// только сама сценка и фразы). Написано по правилам уроков: живо, как в мессенджере; текст — одна-две короткие фразы (≈120 знаков), длиннее — голосовое; без родовых форм («сказал/сказала»);
// озвучиваемое — без точек, многоточий, восклицательных знаков и тире. Автор может задать своё вступление: dialog.intro — массив сообщений. Чистые функции.
// Перед сценой Пит ещё даёт ШПАРГАЛКУ (cheat: фразы, которые пригодятся, с переводом — dialog.cheat или целевая фраза) — подготовка перед заданием, чтобы сцена была «я это уже умею», а не экзамен.
// После сцены разбор начинается с того, что ученик сказал САМ, дальше — фраза, перенос, ОДНО замечание на следующий раз, звёзды и награда. Оценок «плохо» и счёта ошибок нет.
// Виды сообщений: cheat { items: [{ text, ru }] } | text { text, tone? } | voice { text } (голосовое, текст — расшифровка) | circle { lines: [text] } (видео-кружок Пита) | rules (картинка-схема правил).
import { ticketLine } from './dialogResultText.js'
import { turnLabel } from './dialogStats.js'

const GO_DEFAULT = { cafe: 'Отправиться в кафе' }

/** Подпись кнопки перехода в сцену */
export const goLabel = dialog => dialog?.scene?.go || GO_DEFAULT[dialog?.scene?.place] || 'Начать сценку'

/** Голосовые заготовки заключения (конечный набор: озвучиваются заранее, в чате играют по ситуации) */
export const OUTRO_VOICE = {
  clean: 'вот это и есть живая речь, без подсказок и без запинок, фраза теперь твоя',
  helped: 'с подсказкой тоже считается, главное что фраза прозвучала, повтори её ещё раз сам',
  assisted: 'в одном месте мне пришлось подсказать целиком, это нормально, повтори фразу вслух ещё раз',
}

const custom = list => list.map((m, i) => (typeof m === 'string' ? { id: `i${i}`, kind: 'text', text: m } : { id: `i${i}`, kind: 'text', ...m }))

/** Шпаргалка: фразы, которые пригодятся в сцене, — свои (dialog.cheat: [{ text, ru }]) или одна целевая фраза модуля */
export function cheatOf(dialog) {
  const own = (dialog?.cheat ?? []).filter(c => c?.text)
  if (own.length) return own.map(c => ({ text: c.text, ru: c.ru ?? '' }))
  return dialog?.target?.phrase ? [{ text: dialog.target.phrase, ru: dialog.target.ru ?? '' }] : []
}

/** Сообщение-шпаргалка (идёт после вступления, перед репетицией) или null */
export const cheatMessage = dialog => (cheatOf(dialog).length ? { id: 'cheat', kind: 'cheat', text: 'держи шпаргалку, эти фразы пригодятся', items: cheatOf(dialog) } : null)

/** Сообщения до сцены. Свои сообщения автора: dialog.intro (первый визит) и dialog.visitIntro (второй визит — приходит из dialog.revisit.intro, см. revisit/dialogRevisit.js) */
export function introMessages(dialog) {
  if (dialog?.visit > 1) {
    if (Array.isArray(dialog.visitIntro) && dialog.visitIntro.length) return custom(dialog.visitIntro)
    return [ // повторный визит: правила уже знакомы — одна строка о ситуации и напоминание про помощь
      { id: 'again', kind: 'text', text: dialog.visit === 2 ? 'Мия снова ждёт в кафе, ситуация новая, фраза та же' : 'прошла неделя, заглянем в кафе ещё раз, проверим, что фраза на месте' },
      { id: 'brief', kind: 'text', text: dialog?.scene?.brief?.ru || 'Говорить нужно по-английски' },
      { id: 'help', kind: 'text', text: 'если что-то не выходит, нажми на мою иконку сверху, я подскажу' },
    ]
  }
  if (Array.isArray(dialog?.intro) && dialog.intro.length) return custom(dialog.intro)
  return [
    { id: 'hi', kind: 'circle', lines: ['привет, это Пит', 'модуль почти позади, осталось закрепить фразу на деле', 'сыграем сценку, а я всё объясню'] },
    { id: 'brief', kind: 'text', text: dialog?.scene?.brief?.ru || 'Сыграем сценку, говорить нужно по-английски' },
    { id: 'who', kind: 'text', text: 'Мия за стойкой, говорить с ней нужно по-английски' },
    { id: 'how', kind: 'voice', text: 'нажимаешь на микрофон и говоришь, он выключится сам, а если сейчас не до голоса, можно ответить текстом' },
    { id: 'rules', kind: 'rules' },
    { id: 'help', kind: 'text', text: 'если Мию не разобрать, нажми на её облачко, я переведу, а не знаешь, что сказать, нажми на мою иконку сверху' },
    { id: 'stars', kind: 'text', text: 'за ответы без моей готовой фразы загораются звёзды ⭐ а золотой билет 🎟 получишь в любом случае' },
  ]
}

/** Репетиция перед сценой: просьба Пита сказать фразу вслух и его ответ на попытку (любой исход — вперёд, в кафе) */
export const rehearseAsk = phrase => ({ id: 'rehearse', kind: 'text', text: `репетиция, Мия пока не слышит, скажи вслух один раз: ${phrase}` })
export const rehearseReply = r => ({ id: 'rehearsed', kind: 'text', text: r.skipped ? 'ладно, скажешь уже в кафе, я рядом' : r.ok ? 'звучит отлично, так Мие и скажи' : r.near ? 'почти, в кафе получится, я рядом' : 'для разминки годится, в кафе я рядом и подскажу' })

/** Все фразы Пита, которые звучат голосом в чате (кружок, голосовые, заключения): для озвучки и «Разбора» */
export function chatVoiceLines(dialog) {
  const out = []
  for (const m of introMessages(dialog)) { if (m.kind === 'circle') out.push(...m.lines); else if (m.kind === 'voice') out.push(m.text) }
  return [...out, ...Object.keys(OUTRO_VOICE).map(k => outroText(dialog, k))]
}

const plural = (n, [one, few, many]) => { const a = n % 10, b = n % 100; return a === 1 && b !== 11 ? one : a >= 2 && a <= 4 && (b < 12 || b > 14) ? few : many }
const quote = s => `«${s}»`
const list = a => (a.length <= 1 ? a.join('') : `${a.slice(0, -1).join(', ')} и ${a.at(-1)}`)

/** Заготовки разбора Пита после сцены. В фигурных скобках — то, что подставит статистика. Автор может переписать любую: dialog.outro[ключ] (холст финала, зона «Чат после кафе») */
export const OUTRO_TEXT = {
  back: 'вернулись 🙂 расскажу, как всё прошло',
  said: 'вот что прозвучало от тебя в кафе: {фразы}',
  inexact: 'в одном месте вышло {услышано}{не хватило}, в следующий раз попробуй целиком',
  unclear: 'Мия переспрашивала {сколько}, так бывает и в жизни, это нормально',
  skippedSome: '{где}: тут фразу целиком дал я, в следующий раз попробуй без меня',
  stars: 'звёзд за сцену: {сколько} из 3',
  note: 'заметил: слово {слово} (артикль) иногда пропускалось, мелочь, но в живой речи звучит иначе',
  phraseSelf: 'фраза {фраза} прозвучала сама, без подсказок',
  phraseHelped: 'фраза {фраза} прозвучала с моей подсказкой',
  phraseMissed: 'фраза {фраза} пока не прозвучала, загляни в кафе ещё раз, она уже близко',
  transferSelf: 'та же рамка в новой ситуации прозвучала сама, без подсказок',
  transferHelped: 'та же рамка в новой ситуации прозвучала с моей подсказкой',
  transferMissed: 'та же рамка в новой ситуации пока не прозвучала, в следующий визит получится',
  ...OUTRO_VOICE,
}

/** Текст заготовки: своя (dialog.outro) или стандартная; vars — что подставить вместо {…} */
export function outroText(dialog, key, vars = {}) {
  const own = dialog?.outro?.[key]
  return String(typeof own === 'string' && own.trim() ? own : OUTRO_TEXT[key] ?? '').replace(/\{([^{}]+)\}/g, (m, name) => (name in vars ? vars[name] : m))
}

const goalKey = (base, help) => `${base}${help === null ? 'Missed' : help === 0 ? 'Self' : 'Helped'}`

/**
 * Разбор Пита после сцены — естественный диалог по настоящей статистике (buildStats): сообщения по очереди, часть текстом, заключение голосовым.
 * @param {{ stats: object, summary: object, reward?: object, finalTicket?: object, dialog?: object }} a
 */
export function outroMessages({ stats, summary, reward = null, finalTicket = null, dialog = null }) {
  const say = (id, key, vars) => ({ id, kind: 'text', text: outroText(dialog, key, vars) })
  const times = n => `${n} ${plural(n, ['раз', 'раза', 'раз'])}`
  const out = [say('back', 'back')]
  const used = stats.helps
  if (stats.said?.length) out.push(say('said', 'said', { фразы: list(stats.said.map(quote)) })) // сначала — что получилось самому
  const phrase = dialog?.target?.phrase
  if (phrase) out.push(say('goal', goalKey('phrase', stats.goals.target), { фраза: quote(phrase) }))
  if (stats.goals.transfer !== null || dialog?.turns?.some(t => t.role === 'transfer')) out.push(say('transfer', goalKey('transfer', stats.goals.transfer)))
  // ОДНО замечание на следующий раз (самое важное), а не список промахов
  if (stats.skipped.length) out.push(say('note', 'skippedSome', { где: list(stats.skipped) }))
  else if (stats.inexact.length) { const x = stats.inexact[0]; out.push(say('note', 'inexact', { услышано: quote(x.heard), 'не хватило': x.missed.length ? `, не хватило: ${list(x.missed)}` : '' })) }
  else if (stats.omitted.length) out.push(say('note', 'note', { слово: quote(stats.omitted[0]) }))
  else if (stats.unclear) out.push(say('note', 'unclear', { сколько: times(stats.unclear) }))
  if (summary.stars) out.push({ id: 'stars', kind: 'text', text: `${outroText(dialog, 'stars', { сколько: summary.stars.count })} ${'⭐'.repeat(summary.stars.count)}`.trim(), tone: 'ok' })
  if (reward?.awarded > 0) out.push({ id: 'xp', kind: 'text', text: `+${reward.awarded} XP`, tone: 'xp' })
  const t = ticketLine(reward?.ticket ?? null, summary.lights.used, finalTicket)
  if (t) out.push({ id: 'ticket', kind: 'text', text: t.text, tone: t.tone })
  if (reward?.failed) out.push({ id: 'fail', kind: 'text', text: 'начисления не дошли до сервера, проверь связь и пройди финал ещё раз', tone: 'muted' })
  const closing = stats.skipped.length ? 'assisted' : used > 0 ? 'helped' : 'clean'
  out.push({ id: 'closing', kind: 'voice', text: outroText(dialog, closing) })
  return out
}

export { turnLabel }
