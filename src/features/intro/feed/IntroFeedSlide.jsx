import { Zap } from 'lucide-react'
import SlideScene from '../../feed/scene/SlideScene.jsx'
import { useFeedPaused } from '../../feed/feedPauseState.js'
import IntroBelt from './IntroBelt.jsx'
import { slideView } from './introFeed.js'
import { useIntroScene } from './useIntroScene.js'
import { useIntroSound } from './useIntroSound.js'
import { sceneVoiced } from './introScene.js'
import '../../../styles/intro-feed.css'
import '../../../styles/intro-selfie.css'
import '../../../styles/intro-belt.css'

// Слайд Пита в ленте (знакомство) — РОЛИК: живая сцена штатного слоя сцен ленты (SlideScene, сцена — introScene.js). Пит стоит в нижней
// половине кадра по плечи, как в игре «Встряхни память»; за спиной — бутафорский конвейер с пилюлями (IntroBelt).
// Звук (useIntroSound.js): реплика слышна — субтитра нет, сцена идёт один раз, потом Пит молча живёт (моргает, дышит; рот закрыт);
// не слышна (звук выключен или реплика не озвучена) — субтитр, по кругу, рот закрыт. Рот двигается только под настоящий звук.
// «Играем» — в стиле «Изучить фразу»; «Не сейчас» — такой же серой кнопкой под ней. Слайд можно пролистать.
// module.intro — { variant: 'invite' | 'again' | 'later', onPlay, onLater } (useIntroFlow().feed.slide через feed/useIntroFeed.js).
export default function IntroFeedSlide({
  module: mod, slideKey, active = false, near = false, tabVisible = true,
  soundOn = false, soundEverOn = false, onSoundOn, onSoundOff, onLock,
}) {
  const s = mod.intro ?? {}
  const v = slideView(s.variant)
  const scene = useIntroScene(s.variant, active || near)
  const snd = useIntroSound({ scene, active, soundOn })
  const [paused] = useFeedPaused()
  return (
    <section
      className="feedSlide introSelfie" data-testid="intro-slide" data-variant={s.variant} data-voiced={sceneVoiced(scene) ? '1' : '0'}
      data-subs={snd.subs ? '1' : '0'} data-two={v.link ? '1' : '0'} data-live={active && tabVisible && !paused ? '1' : '0'}
    >
      <IntroBelt />
      {scene && (
        <SlideScene
          key={s.variant} scene={scene} slideKey={slideKey} moduleId={mod.id} active={active} near={near} tabVisible={tabVisible}
          soundOn={soundOn} soundEverOn={soundEverOn} onSoundOn={onSoundOn} onSoundOff={onSoundOff} onLock={onLock}
          once={snd.once} keepIdle mouthOnlyWithSound audioOpen={snd.audioOpen} onSceneState={snd.onSceneState}
        />
      )}
      <div className="feedPauseGuard" aria-hidden="true" />
      <button type="button" className="feedLearnBtn" onClick={s.onPlay} data-testid="intro-play">
        <Zap fill="currentColor" />
        {v.main}
      </button>
      {v.link && <button type="button" className="introLaterBtn" onClick={s.onLater} data-testid="intro-later">{v.link}</button>}
    </section>
  )
}
