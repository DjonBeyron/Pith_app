// «Урок с Питом» пройден (по диалогу, в localStorage): при первом заходе кафе закрыто замком до урока, потом урок можно пропустить или повторить. Тексты карточки и реплик чата вокруг урока.
const KEY = 'pithy_dlg_lesson_v1'
export const LESSON_TITLE = 'Урок с Питом'
export const LESSON_TEXT = {
  again: 'Урок можно пройти ещё раз, а можно сразу идти в кафе',
  done: 'Готово, весь разговор при тебе. Мия уже ждёт, идём в кафе?',
  quit: 'Урок не закончен. Пройди его до конца, и кафе откроется',
  card: 'Весь разговор в кафе по шагам, пара минут',
  locked: 'Откроется после урока',
}
const readAll = () => { try { return JSON.parse(localStorage.getItem(KEY) || '{}') || {} } catch { return {} } }
export const lessonPassed = id => !!readAll()[id ?? '']?.done
export function saveLesson(id, picks = {}) {
  const all = readAll()
  all[id ?? ''] = { done: true, picks }
  try { localStorage.setItem(KEY, JSON.stringify(all)) } catch { /* приватный режим: урок предложат снова */ }
}
