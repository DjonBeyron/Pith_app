// Сообщения Пита в обычном чате ВОКРУГ сцены (владелец 2026-12-01): перед кафе — Пит встречает, объясняет правила (с картинкой-схемой) и даёт кнопку «Отправиться в кафе»;
// после кафе — Пит возвращается в чат и разбирает пройденное. Автор может задать свои сообщения: dialog.intro — массив строк или { text } / { kind: 'rules' };
// кнопка — dialog.scene.go (строка). Всё по-русски (чат-обёртка — служебный текст Пита, как справка; английский — только сама сценка). Чистые функции.
import { ticketLine, independenceLine } from './dialogResultText.js'

const GO_DEFAULT = { cafe: 'Отправиться в кафе' }

/** Подпись кнопки перехода в сцену */
export const goLabel = dialog => dialog?.scene?.go || GO_DEFAULT[dialog?.scene?.place] || 'Начать сценку'

/** Сообщения до сцены: [{ id, text } | { id, kind: 'rules' }] */
export function introMessages(dialog) {
  const custom = dialog?.intro
  if (Array.isArray(custom) && custom.length) return custom.map((m, i) => (typeof m === 'string' ? { id: `i${i}`, text: m } : { id: `i${i}`, ...m }))
  return [
    { id: 'hi', text: 'Привет! Это снова Пит. Модуль почти пройден — осталось закрепить фразу на деле.' },
    { id: 'brief', text: dialog?.scene?.brief?.ru || 'Сыграем сценку: ты говоришь по-английски, я рядом.' },
    { id: 'how', text: 'Как это работает: нажимаешь на микрофон и говоришь, он выключается сам. Больше ничего нажимать не нужно.' },
    { id: 'rules', kind: 'rules' },
    { id: 'help', text: 'Я всегда на связи. Застрял — нажми на мою иконку сверху или на «Пит, помоги», можно сказать вслух: Pit, help. Подсказок три: уложишься — получишь золотой билет.' },
  ]
}

/** Одно замечание Пита от первого лица (по замеру в сцене) */
function noteText(note) {
  if (note?.kind === 'article') return `Я заметил: слово «${note.word}» (артикль) иногда пропускалось. Мелочь, но в живой речи звучит иначе`
  if (note?.kind === 'assisted') return 'В одном месте я подсказал фразу целиком — повтори её завтра сам'
  return null
}

/** Сообщения после сцены — разбор Пита по замерам: [{ id, text, tone? }] */
export function outroMessages({ summary, reward = null, finalTicket = null }) {
  const out = [{ id: 'back', text: 'Вернулись! Вот что я заметил.' }]
  const used = summary.lights.used
  out.push({ id: 'lights', text: used === 0 ? 'Ты ни разу не позвал меня — подсказки не понадобились.' : `Ты звал меня в ${used} ${used === 1 ? 'ходе' : 'ходах'} из трёх возможных подсказок.` })
  const alone = independenceLine(summary.targetHits)
  if (alone) out.push({ id: 'alone', text: alone })
  const note = noteText(summary.note)
  if (note) out.push({ id: 'note', text: note })
  if (reward?.awarded > 0) out.push({ id: 'xp', text: `+${reward.awarded} XP`, tone: 'xp' })
  const t = ticketLine(reward?.ticket ?? null, used, finalTicket)
  if (t) out.push({ id: 'ticket', text: t.text, tone: t.tone })
  if (reward?.failed) out.push({ id: 'fail', text: 'Начисления не дошли до сервера — проверь связь и пройди финал ещё раз', tone: 'muted' })
  return out
}
