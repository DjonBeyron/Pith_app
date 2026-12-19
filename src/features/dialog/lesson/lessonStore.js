// Репетиция с Питом перед кафе: тексты чата вокруг неё (выбор после кружка Пита, карточка, реплики) и отметка «пройдена» (по диалогу, в localStorage — вместе с ответами ученика).
// Владелец 2026-12-17: после кружка и вопроса Пита — выбор «Порепетировать» / «Сразу в кафе» панелью внизу; карточек-ссылок в чате нет: выбрал — и сразу переход (DialogPassage).
// После репетиции Пит пишет, что репетиция на паузе, и выбор «Продолжить репетицию» / «К Мии в кафе» появляется снова (продолжение — пока с начала: PitLesson не умеет стартовать с шага).
const KEY = 'pithy_dlg_lesson_v1'
export const PASS_PART = 0.3
export const LESSON_TEXT = {
  pickLesson: 'Порепетировать',
  pickCafe: 'Сразу в кафе',
  resumeLesson: 'Продолжить репетицию',
  resumeCafe: 'К Мии в кафе',
  paused: 'репетиция на паузе. можно продолжить репетицию или сразу пойти к Мии',
}
const readAll = () => { try { return JSON.parse(localStorage.getItem(KEY) || '{}') || {} } catch { return {} } }
export function saveLesson(id, picks = {}) {
  const all = readAll()
  all[id ?? ''] = { done: true, picks }
  try { localStorage.setItem(KEY, JSON.stringify(all)) } catch { /* приватный режим: урок предложат снова */ }
}
