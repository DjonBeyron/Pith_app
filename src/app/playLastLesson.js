import { unlockSafely } from '../features/lessons/launchUnlock.js'
import { findLessonModule } from '../shared/lib/curriculaApi.js'

// Кнопка ▶ на плашке «Продолжить редактирование» (ResumeEditingToast): сразу
// играть последний правленый урок. Путь тот же, что у тапа по уроку в схеме
// модуля: админка → схема модуля → карточка запуска → плеер (CurriculumView),
// только схему и карточку открываем за админа сами (useModuleAutoPlay.js).
//
// Звук открываем здесь, в самом тапе: дальше урок стартует без второго жеста
// (карточка запуска сама нажимает «Начать»), а iOS даёт аудио только жестом.
// Нод урока в этот момент ещё нет, поэтому открываем и звук сцен — как делает
// карточка «Вернись к фразе» (RevisitCard).
//
// lesson — запись из lastEditedLesson.js: { id, title, module? }.
// openModule(request) — просьба админке открыть схему модуля (ShellV2: moduleRequest);
// openLesson(lesson) — урок без модуля вокруг (слой LessonNavOverlay).
export function playLastLesson(lesson, { openModule, openLesson }, deps = { unlock: unlockSafely, find: findLessonModule }) {
  if (!lesson?.id) return Promise.resolve(null)
  deps.unlock([{ type: 'scene' }])
  // Модуль записан в памяти урока — открываем сразу, без похода в сеть
  if (lesson.module?.id) return Promise.resolve(launch(lesson, lesson.module, openModule))
  // Старая запись (или урок открывали мимо схемы) — ищем модуль по lesson_ids
  return Promise.resolve()
    .then(() => deps.find(lesson.id))
    .catch(() => null)
    .then(m => {
      if (m?.id) return launch(lesson, m, openModule)
      // Урок ни в одном модуле не состоит — играем его отдельно, тем же путём,
      // что и закладку из «Моих уроков»
      openLesson(lesson)
      return 'lesson'
    })
}

function launch(lesson, module, openModule) {
  openModule(playRequest(lesson, module))
  return 'module'
}

// Просьба админке: открыть схему модуля и сразу запустить в ней урок
export function playRequest(lesson, module) {
  return { id: module.id, title: module.title ?? '', isPro: !!module.isPro, playLessonId: lesson.id }
}
