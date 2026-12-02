// Сообщения Пита в обычном чате ВОКРУГ сцены (владелец 2026-12-01): ПЕРЕД кафе — нормальный диалог с видео-кружком Пита, текстом, голосовым и картинкой-схемой правил, по очереди, не шквалом;
// ПОСЛЕ кафе — Пит возвращается в чат и разбирает пройденное по НАСТОЯЩЕЙ статистике (dialogStats.js): сколько раз обращались за помощью, что вышло неточно, что пропущено. Всё по-русски (английский —
// только сама сценка и фразы). Написано по правилам уроков: живо, как в мессенджере; текст — одна-две короткие фразы (≈120 знаков), длиннее — голосовое; без родовых форм («сказал/сказала»);
// озвучиваемое — без точек, многоточий, восклицательных знаков и тире. Автор может задать своё вступление: dialog.intro — массив сообщений. Чистые функции.
// Виды сообщений: text { text, tone? } | voice { text } (голосовое, текст — расшифровка) | circle { lines: [text] } (видео-кружок Пита) | rules (картинка-схема правил).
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

/** Сообщения до сцены */
export function introMessages(dialog) {
  if (dialog?.visit > 1) return [ // повторный визит: правила уже знакомы — одна строка о ситуации и напоминание про помощь
    { id: 'again', kind: 'text', text: dialog.visit === 2 ? 'Мия снова ждёт в кафе, ситуация новая, фраза та же' : 'прошла неделя, заглянем в кафе ещё раз, проверим, что фраза на месте' },
    { id: 'brief', kind: 'text', text: dialog?.scene?.brief?.ru || 'Говорить нужно по-английски' },
    { id: 'help', kind: 'text', text: 'если что-то не выходит, нажми на мою иконку сверху, я подскажу' },
  ]
  const custom = dialog?.intro
  if (Array.isArray(custom) && custom.length) return custom.map((m, i) => (typeof m === 'string' ? { id: `i${i}`, kind: 'text', text: m } : { id: `i${i}`, kind: 'text', ...m }))
  return [
    { id: 'hi', kind: 'circle', lines: ['привет, это Пит', 'модуль почти позади, осталось закрепить фразу на деле', 'сыграем сценку, а я всё объясню'] },
    { id: 'brief', kind: 'text', text: dialog?.scene?.brief?.ru || 'Сыграем сценку, говорить нужно по-английски' },
    { id: 'who', kind: 'text', text: 'Мия за стойкой, говорить с ней нужно по-английски' },
    { id: 'how', kind: 'voice', text: 'нажимаешь на микрофон и говоришь, он выключится сам, а если сейчас не до голоса, можно ответить текстом' },
    { id: 'rules', kind: 'rules' },
    { id: 'help', kind: 'text', text: 'если что-то не выходит, нажми на мою иконку сверху, я подскажу' },
    { id: 'lights', kind: 'text', text: 'золотой билет 🎟 получишь в любом случае, а пройдёшь без подсказок, будет «Чистый финал»' },
  ]
}

/** Все фразы Пита, которые звучат голосом в чате (кружок, голосовые, заключения): для озвучки и «Разбора» */
export function chatVoiceLines(dialog) {
  const out = []
  for (const m of introMessages(dialog)) { if (m.kind === 'circle') out.push(...m.lines); else if (m.kind === 'voice') out.push(m.text) }
  return [...out, ...Object.values(OUTRO_VOICE)]
}

const plural = (n, [one, few, many]) => { const a = n % 10, b = n % 100; return a === 1 && b !== 11 ? one : a >= 2 && a <= 4 && (b < 12 || b > 14) ? few : many }
const quote = s => `«${s}»`
const list = a => (a.length <= 1 ? a.join('') : `${a.slice(0, -1).join(', ')} и ${a.at(-1)}`)

/** Строки про цели: твоя фраза и перенос — сами / с подсказкой / не прозвучали */
function goalLine(name, help) {
  if (help === null) return `${name} так и не прозвучала, можно пройти финал ещё раз`
  return help === 0 ? `${name} прозвучала сама, без подсказок` : `${name} прозвучала с моей подсказкой`
}

/**
 * Разбор Пита после сцены — естественный диалог по настоящей статистике (buildStats): сообщения по очереди, часть текстом, заключение голосовым.
 * @param {{ stats: object, summary: object, reward?: object, finalTicket?: object, dialog?: object }} a
 */
export function outroMessages({ stats, summary, reward = null, finalTicket = null, dialog = null }) {
  const out = [{ id: 'back', kind: 'text', text: 'вернулись 🙂 расскажу, как всё прошло' }]
  const used = stats.helps
  out.push({ id: 'help', kind: 'text', text: used === 0
    ? 'за подсказкой ко мне не обращались ни разу'
    : `за подсказкой обращались ${used} ${plural(used, ['раз', 'раза', 'раз'])}: ${list(stats.helpTurns)}` })
  if (stats.inexact.length) {
    const x = stats.inexact[0]
    out.push({ id: 'inexact', kind: 'text', text: `неточно вышло ${quote(x.heard)}${x.missed.length ? `, не хватило: ${list(x.missed)}` : ''}` })
  } else if (stats.unclear) out.push({ id: 'unclear', kind: 'text', text: `Мия не расслышала ${stats.unclear} ${plural(stats.unclear, ['раз', 'раза', 'раз'])}, говорить лучше чуть чётче` })
  else out.push({ id: 'exact', kind: 'text', text: 'неточностей, из-за которых Мия переспрашивала, не было' })
  out.push({ id: 'skipped', kind: 'text', text: stats.skipped.length ? `${list(stats.skipped)}: эту часть я подсказал целиком` : 'пропущенных частей нет' })
  if (stats.omitted.length) out.push({ id: 'note', kind: 'text', text: `заметил: слово ${quote(stats.omitted[0])} (артикль) иногда пропускалось, мелочь, но в живой речи звучит иначе` })
  const phrase = dialog?.target?.phrase
  if (phrase) out.push({ id: 'goal', kind: 'text', text: goalLine(`фраза ${quote(phrase)}`, stats.goals.target) })
  if (stats.goals.transfer !== null || dialog?.turns?.some(t => t.role === 'transfer')) out.push({ id: 'transfer', kind: 'text', text: goalLine('та же рамка в новой ситуации', stats.goals.transfer) })
  if (reward?.awarded > 0) out.push({ id: 'xp', kind: 'text', text: `+${reward.awarded} XP`, tone: 'xp' })
  const t = ticketLine(reward?.ticket ?? null, summary.lights.used, finalTicket)
  if (t) out.push({ id: 'ticket', kind: 'text', text: t.text, tone: t.tone })
  if (reward?.failed) out.push({ id: 'fail', kind: 'text', text: 'начисления не дошли до сервера, проверь связь и пройди финал ещё раз', tone: 'muted' })
  const closing = stats.skipped.length ? 'assisted' : used > 0 ? 'helped' : 'clean'
  out.push({ id: 'closing', kind: 'voice', text: OUTRO_VOICE[closing] })
  return out
}

export { turnLabel }
