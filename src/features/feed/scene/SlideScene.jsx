import { memo, useCallback, useEffect, useMemo, useRef } from 'react'
import SceneRendererRaw from '../../scene/v2/SceneRenderer.jsx'
import { backgroundSprite } from '../../scene/v2/sprites/spriteRegistry.js'
import { perfFlags } from '../../../shared/lib/perfFlags.js'
import { useFeedSlow } from '../feedSlowState.js'
import { useSlideScenePlay } from './useSlideScenePlay.js'
import SlideSceneChips from './SlideSceneChips.jsx'
import SceneTaskPanel from './SceneTaskPanel.jsx'
import { useSceneTask } from './useSceneTask.js'
import { useAfterPaint } from './useAfterPaint.js'
import { useFeedSceneVoice } from './useFeedSceneVoice.js'
import { useSceneAudioPrefetch } from './useSceneAudioPrefetch.js'
import { useFeedFrame } from './useFeedFrame.js'
import { isSolo } from '../../scene/v2/scenePit.js'
import { sceneTrace } from '../../scene/v2/sceneTrace.js'
import { sceneLayerMode, loopedScene, sceneSound, sceneRate } from './slideSceneRules.js'

// SceneRenderer без memo перерисовывал всё SVG-дерево сцены на каждое изменение состояния задания (тап по микрофону, «Готово»: ~45 мс на
// CPU 4× — ровно на первом кадре ухода панели). Его пропсы стабильны (scene — loopedScene из useMemo, onState/apiRef — стабильные, остальное
// примитивы), поэтому рендер сцены пропускается, пока она сама не меняется.
const SceneRenderer = memo(SceneRendererRaw)

// Слой сцены «два кота говорят» на слайде ленты — тот же контракт, что у
// SlideVideo (active/near/tabVisible/soundOn/…), вместо <video> — SceneRenderer:
//   active → live (режиссёр, облачки, рот, голос при soundOn; по кругу, как
//            зацикленное видео); perfFlags.noVideo → статичный кадр;
//   near   → static: первый кадр без анимаций и аудио (прогрев соседа);
//   далеко → постер/скелетон, как у видео.
// Живая сцена одновременно — только на активном слайде. Слабое устройство → lite
// (решает сам SceneRenderer по deviceTier). data-scrolling у .feedSwiper ставит
// CSS-анимации котов на паузу (scene-v2-cat.css — селектор по любому предку).
// Замедление 0.5x (зона над лайком) приходит через feedSlowState → rate.
// Задание «О чём диалог» (useSceneTask): сцена с заданием у режиссёра не зациклена (loopedScene) — после первого полного
// круга она стоит на последней реплике, снизу выезжает панель (SceneTaskCover); пока панель в DOM — режиссёр стоит
// (freeze → paused), свайп заблокирован (onLock); панель ушла — круг заново (play из useSceneTask).
function SlideScene({
  scene, sceneId = null, posterUrl = null, slideKey, moduleId = null, active = false, near = false, tabVisible = true,
  soundOn = false, soundEverOn = false, onSoundOn, onSoundOff, onLock, frameIndex = null,
  // Слайд Пита (intro/feed/IntroFeedSlide.jsx); по умолчанию всё как было. once (true / false вместо null) — сцена у режиссёра не зациклена, а круг
  // заново запускается отсюда, пока once = false: правило можно менять на ходу, не пересобирая сцену; keepIdle — доигравшая сцена живёт дальше;
  // mouthOnlyWithSound — рот только пока реплика слышна; onSceneState — состояние режиссёра; audioWaitMs — сколько ждать начала звука реплики (иначе 7 с)
  once = null, keepIdle = false, mouthOnlyWithSound = false, onSceneState = null, audioWaitMs = null,
}) {
  const wanted = sceneLayerMode({ active, near, noVideo: !!perfFlags.noVideo })
  // скрытая вкладка: активный слайд стоит статичным кадром, речи нет. Режиссёр стартует ПОСЛЕ первого кадра нового слайда
  // (useAfterPaint): HUD и панель действий уже на экране, тяжёлый запуск сцены их не задерживает
  const live = useAfterPaint(wanted === 'live' && tabVisible)
  const mode = live ? 'live' : wanted === 'live' ? 'static' : wanted
  const ownLoop = once !== null
  const looped = useMemo(() => { const s = loopedScene(scene); return ownLoop && s ? { ...s, options: { ...s.options, loop: false } } : s }, [scene, ownLoop])
  const slow = useFeedSlow(slideKey)
  // Звук ленты — общий: на iOS голос сцены идёт через запасной элемент, открытый жестом включения звука (useFeedSceneVoice.js).
  // gestureLocked — звук включён, а браузер его не дал: только тогда сцена идёт «без звука», с чипом (тап по нему открывает звук везде)
  const gestureLocked = useFeedSceneVoice({ active, soundOn }).blocked
  const pb = useSlideScenePlay({ live, active, moduleId, soundOn, onSoundOn, onSoundOff })
  const task = useSceneTask({ scene, sceneId, active, live, apiRef: pb.apiRef, onLock, soundOn: soundOn && !gestureLocked })
  const taskState = task.onState
  const onState = useCallback(st => { onSceneState?.(st); if (once !== true) taskState(st) }, [onSceneState, once, taskState]) // once: круг заново не запускаем (повтор — taskState: «круг доиграл — заново»)
  // Реплику стало слышно посреди круга (включили звук на самом слайде) — сцена начинается сначала: со звуком она идёт один раз, целиком
  const wasOnce = useRef(once), { apiRef } = pb
  useEffect(() => { if (live && once === true && wasOnce.current === false) { sceneTrace('слайд-сцена: реплику стало слышно посреди круга → сцена с начала (один раз)'); apiRef.current?.restart?.() } wasOnce.current = once }, [once, live, apiRef])
  useSceneAudioPrefetch({ scene, active, near }) // сосед: первая реплика в кэш озвучки заранее (useSceneAudioPrefetch.js)
  // Кадр сцены (useFeedFrame / feedFrameCalc.js): ноги котов — над блоком фразы и кнопкой, лишний верх уходит за край;
  // пол сцены продолжается вниз за viewBox (backgrounds.js), градиент корня (feed-scene.css) — только запасной фон под скелетоном
  const colors = backgroundSprite(scene?.location)?.colors
  const floor = colors?.floor ?? '#c9a27a'
  const wall = colors?.wall ?? '#e8eef5'
  const rootRef = useRef(null)
  useFeedFrame(rootRef, scene?.options?.feedFrame, isSolo(scene)) // кадрирование (options.feedFrame + размер слайда) → CSS-переменные

  return (
    <div ref={rootRef} className="slideSceneRoot" data-mode={mode} style={{ '--scene-floor': floor, '--scene-wall': wall }} onClick={pb.onTap}>
      {mode === 'skeleton' ? (
        posterUrl
          ? <div className="feedPosterBg" style={{ backgroundImage: `url("${posterUrl}")` }} />
          : <div className="feedSkeleton" />
      ) : (
        <SceneRenderer
          scene={looped} mode={mode} active={active && tabVisible} paused={pb.paused || task.freeze}
          frameIndex={frameIndex} sound={sceneSound(soundOn && !gestureLocked)} rate={sceneRate(slow)} showProgress={false} apiRef={pb.apiRef} onState={onState} keepIdle={keepIdle} mouthOnlyWithSound={mouthOnlyWithSound} audioWaitMs={audioWaitMs}
        />
      )}
      {task.mounted && task.info && <SceneTaskPanel task={task} apiRef={pb.apiRef} total={scene?.timeline?.length ?? 0} />}
      <SlideSceneChips
        paused={pb.paused} active={active} soundOn={soundOn && !gestureLocked} soundEverOn={soundEverOn && !gestureLocked}
        onSoundOn={pb.soundOn} onSoundOff={pb.soundOff}
      />
    </div>
  )
}

// memo: слайд перерисовывается на каждую клавишу «Ловли» — слой сцены от этого не меняется
export default memo(SlideScene)
