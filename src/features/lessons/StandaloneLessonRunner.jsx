import { useEffect, useState } from 'react'
import { traceLaunch } from '../../shared/lib/launchTrace.js'
import LessonLaunchCard from './LessonLaunchCard.jsx'
import EnergyPaywall from './EnergyPaywall.jsx'
import LessonPlayer from '../player/LessonPlayerLazy.jsx'
import PitFinalPlayer from './PitFinalPlayer.jsx'
import { useFinalModule, markModuleDoneWeek } from './finalModule.js'
import { finalStartApi } from './finalStart.js'
import { useAuth } from '../../shared/lib/useAuth.js'
import { usePayloadBlobsRelease } from '../player/usePayloadBlobs.js'
import { startLessonOptimistic } from './launchStart.js'
import { markLessonCompleted } from '../../shared/lib/completedLessons.js'

// Урок БЕЗ модуля вокруг — для перехода по ноде-ссылке (lesson_ref, канвас)
// и для закладки на отдельный урок в «Мои уроки» (MyLessons.jsx). В отличие
// от CurriculumView.jsx: без карты уроков, финального билета и приоритетов
// анализа — просто запуск (с обычной проверкой энергии) и честное
// завершение своим набором наград (XP + звёзды), выход всегда наружу через
// onExit, а не в чей-то модуль.
// Урок с финалом-диалогом открывается тем же плеером, что в схеме модуля (PitFinalPlayer), с теми же начислениями.
// onStarted — урок реально пошёл (плеер на экране): слой над «Моими уроками»
// по нему возвращает себе сплошной фон, см. LessonNavOverlay.jsx
export default function StandaloneLessonRunner({ lessonId, lessonTitle = '', onExit, onStarted }) {
  const [playerData, setPlayerData] = useState(null)
  usePayloadBlobsRelease(playerData) // blob логотипа — отзыв после закрытия плеера
  const [noEnergy,   setNoEnergy]   = useState(null)
  const { user } = useAuth()
  const module = useFinalModule(lessonId, !!playerData?.pitDialog) // undefined — ещё ищем
  useEffect(() => { if (playerData) traceLaunch(`плеер: LessonPlayer смонтирован, нод ${playerData.nodes?.length ?? '?'}`) }, [playerData])

  // Плеер сразу, ответ start_lesson параллельно; отказ (энергия на нуле) — плеер закрывается, пейволл (launchStart.js)
  function handleStart(data) {
    startLessonOptimistic(lessonId, {
      api: finalStartApi(user?.id, !!data.pitDialog),
      open: () => { setPlayerData(data); onStarted?.() },
      deny: res => { setPlayerData(null); setNoEnergy({ nextAt: res.next_at }) },
    })
  }

  if (playerData?.pitDialog) {
    if (module === undefined) return <div className="dlgFinal" aria-busy="true" />
    return <PitFinalPlayer playerData={playerData} lessonId={lessonId} user={user} module={module} onClose={onExit}
      onSummaryClose={() => { markLessonCompleted(lessonId); if (module) markModuleDoneWeek(); onExit() }} />
  }

  if (playerData) {
    return (
      <LessonPlayer
        nodes={playerData.nodes}
        files={playerData.files}
        lessonTitle={playerData.title}
        lessonXp={playerData.lessonXp ?? 0}
        lessonId={lessonId}
        teacherName={playerData.teacherName}
        teacherLogo={playerData.teacherLogo}
        teacherLogoCrop={playerData.teacherLogoCrop}
        videoAutoSound={playerData.videoAutoSound ?? false}
        initialBlobMap={playerData.blobMap}
        startNodeId={playerData.startNodeId ?? null}
        historyIds={playerData.historyIds ?? null}
        resumedXp={playerData.resumedXp ?? 0}
        starsEligible
        onClose={onExit}
        onSummaryClose={() => { markLessonCompleted(lessonId); onExit() }}
      />
    )
  }

  return (
    <>
      <LessonLaunchCard lessonId={lessonId} lessonTitle={lessonTitle} onStart={handleStart} onClose={onExit} />
      {noEnergy && (
        <EnergyPaywall nextAt={noEnergy.nextAt} onClose={() => { setNoEnergy(null); onExit() }} />
      )}
    </>
  )
}
