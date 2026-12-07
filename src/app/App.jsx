import LocalTtsStartOffer from '../shared/ui/LocalTtsStartOffer.jsx'
import { lazy, Suspense, useEffect } from 'react'
import { warmSoundFiles } from '../shared/lib/sounds.js'
import { installAudioRestore } from '../shared/lib/audioRestore.js'
// Личные настройки звука из шестерёнки урока: при загрузке регистрируют фильтр звуков (lessonPrefs.js)
import '../features/player/lessonPrefs.js'
import ShellV2 from './ShellV2.jsx'
import LessonNavOverlay from './LessonNavOverlay.jsx'
import AppPerfProbe from './AppPerfProbe.jsx'
import { useAdmin } from './AdminContext.jsx'
import { useIdlePrewarm } from './useIdlePrewarm.js'
import { useTimelineAutosave } from '../features/timeline/timelineAutosave.js'
import { useResumeHeal } from './resumeHeal.js'
import { useVoskBackground } from '../shared/lib/vosk/useVoskBackground.js'
import { confirmBoot } from '../shared/lib/shellClient.js'

// Стенд «SVG-сцена» (features/scene) — прототип замены видео: открывается по ?scene=1
// вместо оболочки, отдельным ленивым чанком. Вкладки ShellV2 не трогаем, в обычной
// сборке чанк не грузится. Данных не читает и не пишет — поэтому без проверки админа
const SceneLab = lazy(() => import('../features/scene/SceneLab.jsx'))
const SCENE_LAB = new URLSearchParams(location.search).get('scene') === '1'
// Стенд сравнения «живой Пит v2» (features/scene/v2/stand): две сцены рядом, старая и новая анимация, замеры — ?scene=cmp. Тоже отдельный чанк, без данных
const SceneCompareStand = lazy(() => import('../features/scene/v2/stand/SceneCompareStand.jsx'))
const SCENE_CMP = new URLSearchParams(location.search).get('scene') === 'cmp'

// Этап 6 миграции завершён: старая оболочка вынесена в old/ (вне git и
// сборки), приложение — это новая оболочка ShellV2.
// LessonNavOverlay — полноэкранный слой перехода по ноде-ссылке (lesson_ref):
// рендерится поверх ShellV2, когда открыт (LessonNavContext.jsx)
export default function App() {
  // Прогрев чанков плеера/повторения/админки в простое после ленты (useIdlePrewarm.js)
  const { isRealAdmin } = useAdmin()
  useIdlePrewarm(isRealAdmin)
  // Админ доиграл «Встряхнём память» → таймлайн прохождения сам уходит на сервер (сыграть на телефоне, смотреть на ПК); у не-админа подписки нет (features/timeline/timelineAutosave.js)
  useTimelineAutosave(isRealAdmin)
  // Возврат из фона: снять остатки блокировок и проверить, что панель вкладок кликабельна (resumeHeal.js)
  useResumeHeal()
  // Тихая фоновая предзагрузка модели Vosk (≈39 МБ) в кэш — без интерфейса, только в простое (shared/lib/vosk/voskBackground.js)
  useVoskBackground()

  // Дебаг-тулбар покадровой отладки — за общим выключателем DEBUG_TOOLS_ON
  // (см. shared/lib/debugToolsEnabled.js): в репозитории он выключен, локально
  // включается строкой VITE_DEBUG_TOOLS=1 в .env.local. Значение известно на
  // этапе сборки, поэтому Vite вырезает и ветку, и сам чанк целиком
  // Звуки интерфейса — в HTTP-кэш сразу после старта (sounds.js)
  // Метка в журнале старта (Админ → «Старт»): App смонтирован (первый эффект)
  // и сообщение воркеру boot-ok: запуск из кеша оболочки удался (shellClient.js — защита от залипания кеша)
  useEffect(() => { window.__startMark?.('app-mounted'); confirmBoot() }, [])

  // После микрофона / вкладки «Голос»: аудиосессия обратно в 'auto', контекст звуков разбужен (audioRestore.js)
  useEffect(() => installAudioRestore(), [])

  useEffect(() => {
    const id = setTimeout(warmSoundFiles, 2500)
    return () => clearTimeout(id)
  }, [])

  useEffect(() => {
    // Условие написано ЛИТЕРАЛЬНО, а не через импортированный DEBUG_TOOLS_ON:
    // Vite подставляет значения import.meta.env на этапе сборки и сворачивает
    // ветку вместе с динамическим import() только когда видит их прямо здесь.
    // Через импорт из другого модуля свёртка не срабатывает — проверено
    // сборкой: в dist/ оказывались и mountDebugTools, и rrweb целиком.
    if (import.meta.env.DEV && import.meta.env.VITE_DEBUG_TOOLS === '1') {
      import('../features/debugTools/mountDebugTools.jsx').then(m => m.mountDebugTools())
    }
  }, [])

  if (SCENE_CMP) {
    return (
      <Suspense fallback={null}>
        <SceneCompareStand />
      </Suspense>
    )
  }

  if (SCENE_LAB) {
    return (
      <Suspense fallback={null}>
        <SceneLab />
      </Suspense>
    )
  }

  return (
    <>
      <ShellV2 />
      <LessonNavOverlay />
      <AppPerfProbe />
      <LocalTtsStartOffer />
    </>
  )
}
