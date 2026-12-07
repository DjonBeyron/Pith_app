import { useState, useEffect, useRef } from 'react'

// Что делать с просьбой «сразу играть урок» в схеме модуля:
//   'wait' — уроки модуля ещё грузятся (или это уроки прежнего модуля) — ждём;
//   'skip' — просьба уже выполнена либо сейчас идёт урок — не трогаем;
//   'play' — открыть карточку запуска этого урока.
export function autoPlayDecision({ request, handled, lessons, loading, busy }) {
  if (!request?.lessonId || request === handled) return 'skip'
  if (busy) return 'skip'
  if (loading || !lessons.some(l => l.id === request.lessonId)) return 'wait'
  return 'play'
}

// Схема модуля (CurriculumView): просьба снаружи сразу играть урок — кнопка ▶
// на плашке «Продолжить редактирование» (app/playLastLesson.js). Открывает ту
// же карточку запуска, что и тап по уроку в схеме (setLaunchId), и возвращает
// id урока, который карточка должна начать сама, без тапа «Начать урок».
//
// request — { lessonId }; новая просьба = новый объект (одна просьба — один
// запуск). Карточку закрыли или урок пошёл (launchId сменился) — автозапуск
// гаснет: следующий тап по этому же уроку в схеме ведёт себя как обычно.
export function useModuleAutoPlay({ request, lessons, loading, busy, launchId, setLaunchId }) {
  const [autoStartId, setAutoStartId] = useState(null)
  const handledRef = useRef(null)

  useEffect(() => {
    const decision = autoPlayDecision({ request, handled: handledRef.current, lessons, loading, busy })
    if (decision === 'wait') return
    handledRef.current = request ?? null
    if (decision !== 'play') return
    // Ответ на разовую просьбу извне, а не синхронизация состояния
    setAutoStartId(request.lessonId)
    setLaunchId(request.lessonId)
  }, [request, lessons, loading, busy, setLaunchId])

  // Подстройка в рендере (как советует React): карточка этого урока уже не открыта
  if (autoStartId && launchId !== autoStartId) setAutoStartId(null)

  return autoStartId && launchId === autoStartId ? autoStartId : null
}
