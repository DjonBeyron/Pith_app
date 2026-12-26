// Начало нырка Пита в конце репетиции (PitLesson ставит data-pit="dive"): по нему экран репетиции начинает растворяться, а под ним уже стоит экран загрузки кафе
// (владелец 2026-12-26: «как только пит уходит вниз, должен начать растворяться весь фон, а под ним уже фон загрузки в кафе»). Следим за атрибутом, файлы lesson/* не трогаем.
export const LESSON_FADE_MS = 560 // растворение репетиции (то же число — .dlgLessonWrap.is-leaving в dialog-passage.css)

/** onDive() — один раз, когда внутри node появился [data-pit="dive"]. Возвращает отписку */
export function watchDive(node, onDive, Observer = globalThis.MutationObserver) {
  if (!node || !Observer) return () => {}
  let done = false
  const seen = new Observer(list => {
    if (done || !list.some(m => m.target?.getAttribute?.('data-pit') === 'dive')) return
    done = true; seen.disconnect(); onDive()
  })
  seen.observe(node, { subtree: true, attributes: true, attributeFilter: ['data-pit'] })
  return () => seen.disconnect()
}
