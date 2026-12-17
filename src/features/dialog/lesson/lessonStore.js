// Репетиция с Питом перед кафе: тексты чата вокруг неё (выбор после кружка Пита, карточка, реплики) и отметка «пройдена» (по диалогу, в localStorage — вместе с ответами ученика).
// Владелец 2026-12-17: после кружка и вопроса Пита — выбор «Порепетировать» / «Сразу в кафе» панелью внизу; карточек-ссылок в чате нет: выбрал — и сразу переход (DialogPassage).
// После репетиции Пит говорит, как прошло (done / enough / quit), и выбор появляется снова.
const KEY = 'pithy_dlg_lesson_v1'
export const PASS_PART = 0.3
export const LESSON_TEXT = {
  pickLesson: 'Порепетировать',
  pickCafe: 'Сразу в кафе',
  done: 'готово, весь разговор при тебе. Мия уже ждёт',
  enough: 'для начала хватит, остальное вспомнишь на месте. идём в кафе?',
  quit: 'можно порепетировать ещё или сразу идти в кафе',
}
const readAll = () => { try { return JSON.parse(localStorage.getItem(KEY) || '{}') || {} } catch { return {} } }
export function saveLesson(id, picks = {}) {
  const all = readAll()
  all[id ?? ''] = { done: true, picks }
  try { localStorage.setItem(KEY, JSON.stringify(all)) } catch { /* приватный режим: урок предложат снова */ }
}
