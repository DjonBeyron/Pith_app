// Репетиция с Питом перед кафе: тексты чата вокруг неё (выбор после кружка Пита, карточка, реплики) и отметка «пройдена» (по диалогу, в localStorage — вместе с ответами ученика).
// Владелец 2026-12-09: после кружка — выбор «Пройти репетицию» / «Отправиться в Микафе»; выбрал репетицию — в чате только её карточка, ссылка на кафе появляется, когда репетиция
// закончена или пройдена хотя бы на PASS_PART и закрыта. Выбрал кафе — сразу ссылка на кафе.
const KEY = 'pithy_dlg_lesson_v1'
export const LESSON_TITLE = 'Репетиция'
export const PASS_PART = 0.3
export const LESSON_TEXT = {
  pickLesson: 'Пройти репетицию',
  pickCafe: 'Отправиться в Микафе',
  done: 'готово, весь разговор при тебе. Мия уже ждёт',
  enough: 'для начала хватит, остальное вспомнишь на месте. идём в кафе?',
  quit: 'пройди хотя бы треть репетиции, и я дам ссылку на кафе',
  card: 'Весь разговор в кафе по шагам, пара минут',
}
const readAll = () => { try { return JSON.parse(localStorage.getItem(KEY) || '{}') || {} } catch { return {} } }
export function saveLesson(id, picks = {}) {
  const all = readAll()
  all[id ?? ''] = { done: true, picks }
  try { localStorage.setItem(KEY, JSON.stringify(all)) } catch { /* приватный режим: урок предложат снова */ }
}
