import { useMemo } from 'react'
import { resolveSceneNode } from '../../../scene/v2/sceneNode.js'
import { clockRingFits } from './sceneClockRingFit.js'
import { useSceneUserValues } from '../../../scene/v2/useSceneUserValues.js'
import { sceneNodeKey } from '../../../scene/v2/warmUserScenes.js'
import SceneFallback from './SceneFallback.jsx'
import SceneBubbleView from './SceneBubbleView.jsx'
import SceneCircleView from './SceneCircleView.jsx'
import SceneFullscreenView from './SceneFullscreenView.jsx'
import { useScenePlayback } from './useScenePlayback.js'
import { sceneAudioSrcOf } from './sceneNodeAudio.js'

// Нода урока `scene` — SVG-сцена «два кота говорят» вместо видео. Данные:
// typeData.scene = { scene: снимок v2, sceneId?, mode: 'bubble' | 'circle',
// showBubbles, start?: 'manual' | 'auto', startDelayMs?, display?, voice? }
// (sceneNode.js; display/voice — переопределения режима показа текста и озвучки
// поверх options сцены). Одна нода — два вида: пузырь (SceneBubbleView) и кружок
// (SceneCircleView); поведение общее (useScenePlayback.js): старт после анимации
// появления (+ задержка ноды) или вручную; тап по пузырю → полный экран (SceneFullscreenView — свой
// рендерер, реплика переносится состоянием), тап по кружку → он увеличивается как видео-кружок
// (useSceneCircleExpand.js). crop ноды — масштаб/сдвиг кадра как у видео (sceneNodeCrop.js). Триггер
// графа — 'played' (сцена доиграла последнюю реплику). Невалидная сцена →
// SceneFallback (текст реплик + «Дальше»), урок не зависает.
//
// Сцена пересчитывается только при смене ССЫЛКИ на typeData.scene (useMemo): в уроке она не меняется, режиссёр посреди реплики
// не пересоздаётся; в режиме разбора правка кадра (crop) и реплик в окне замечания применяется сразу.
// Сцена-шаблон (vars): слова пользователя подставляются ДО старта режиссёра (useSceneUserValues: общий стор слов, зерно
// «день + id сцены», ожидание ≤ 500 мс, потом запасное слово); пока значения не готовы, автозапуск и тап не работают, а после
// готовности сцена больше не меняется. Нода в истории слов не грузит — запасное слово. Тот же модуль играет карточки повтора.
// ended у видов — pb.frameFrozen: защёлка конца с задержкой на успокоение позы (sceneSettle.js), а не сырое pb.ended.
// lessonFiles — файлы урока с прогревом (withBlobs): озвучка реплик (audioUrl)
// играет из blob, если он уже скачан (sceneNodeAudio.js), иначе по ссылке.
// audioSrcOf — готовая функция «ссылка → blob» вместо lessonFiles (чат финала-диалога: свой прогрев озвучки, useVoiceWarm); не задана — как раньше, из lessonFiles.
// clockRing — кольцо кружка по часам звука (useSceneClockRing.js) вместо оценок и якорей: true / false — явно, по умолчанию (null) — само, где сцене это подходит
// (sceneClockRingFit.js). retryShortLine — сорванная реплика (файл есть, а кончилась мгновенно) запускается заново один раз (sceneLineRetry.js): по умолчанию у кружка.
// overlayExpand — кружок раскрывается слоем поверх ленты, историю не сдвигает (circle/useCircleExpand.js overlay): по умолчанию включено.
// freezeIdle — кружок с запуском вручную до первого тапа — статичный кадр без режиссёра и анимаций (как доигравший); oneLine — сцене разрешена одна реплика. Обе — только финал-диалог.
export default function SceneModule({ node, lessonFiles = null, audioSrcOf: ownSrcOf = null, clockRing = null, freezeIdle = false, retryShortLine = null, oneLine = false, overlayExpand = true, onDone, adminPreview = false, pending = false, bottomOffset = 0 }) {
  const sceneData = node.typeData?.scene
  const std = useMemo(() => resolveSceneNode(sceneData, { fill: false }), [sceneData])
  const raw = useMemo(() => (oneLine ? resolveSceneNode(sceneData, { fill: false, minLines: 1 }) : std), [sceneData, oneLine, std]) // oneLine — сцене разрешена одна реплика (кружок финала из склеенного файла)
  const isHistory = !!node.isHistory
  const user = useSceneUserValues(raw.scene, { key: sceneNodeKey(node), enabled: !isHistory })
  const resolved = useMemo(() => (user.scene === raw.scene ? raw : { ...raw, scene: user.scene }), [raw, user.scene])
  // Кружок-сцена урока по умолчанию (владелец 2026-12-25: «распространить на другие уроки»): раскрытие слоем поверх ленты, перезапуск сорванной реплики и — где сцене
  // хватает часов одного файла (sceneClockRingFit.js) — кольцо по часам звука. Явный проп (true / false) сильнее; сцена пузырём — как раньше
  const circle = resolved.mode === 'circle'
  const ring = useMemo(() => clockRing ?? (circle && clockRingFits(resolved.scene, resolved.voice)), [clockRing, circle, resolved.scene, resolved.voice])
  const pb = useScenePlayback({ resolved, pending, isHistory, onDone, ready: user.ready || isHistory, retryShortLine: retryShortLine ?? circle })
  const audioSrcOf = useMemo(() => ownSrcOf ?? sceneAudioSrcOf(lessonFiles), [ownSrcOf, lessonFiles])

  if (!resolved.scene) {
    return (
      <SceneFallback
        raw={node.typeData?.scene?.scene ?? null} errors={resolved.errors}
        pending={pending} adminPreview={adminPreview} onDone={onDone}
      />
    )
  }
  const common = {
    scene: resolved.scene, showBubbles: resolved.showBubbles, display: resolved.display, voice: resolved.voice, crop: resolved.crop, audioSrcOf,
  }
  const st = pb.state
  const live = {
    isHistory, ended: pb.frameFrozen, pending, status: st.status, index: st.index, run: st.run, at: st.at, anchorMs: st.anchorMs, total: st.total, mode: st.mode,
    paused: pb.paused || pb.fsOpen, sound: pb.sound, rate: pb.rate, soundChip: pb.soundChip, onEnableSound: pb.enableSound,
    apiRef: pb.apiRef, rootRef: pb.rootRef, onState: pb.onState,
  }
  return (
    <>
      {resolved.mode === 'circle'
        ? <SceneCircleView {...common} {...live} clockRing={ring} freezeIdle={freezeIdle && resolved.start === 'manual'} overlayExpand={overlayExpand} bottomOffset={bottomOffset} onExpand={pb.expandPlay} onFreeze={pb.freeze} trace={pb.trace} tag={pb.tag} soundChip={pb.soundChip} />
        : <SceneBubbleView {...common} {...live} onTap={pb.handleTap} />}
      {pb.fsOpen && (
        <SceneFullscreenView
          {...common} paused={pb.paused} sound={pb.sound} muted={pb.muted} rate={pb.rate}
          status={st.status} index={st.index} run={st.run} at={st.at} anchorMs={st.anchorMs}
          apiRef={pb.fsApiRef} onState={pb.onFsState} rootRef={pb.rootRef}
          onTogglePause={pb.togglePause} onClose={pb.closeFs}
        />
      )}
    </>
  )
}
