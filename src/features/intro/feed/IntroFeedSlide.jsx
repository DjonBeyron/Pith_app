import { Zap } from 'lucide-react'
import SlideScene from '../../feed/scene/SlideScene.jsx'
import { slideView } from './introFeed.js'
import { useIntroScene } from './useIntroScene.js'
import { sceneVoiced } from './introScene.js'
import '../../../styles/intro-feed.css'
import '../../../styles/intro-selfie.css'

// Слайд Пита в ленте (знакомство) — РОЛИК: живая сцена, в которой Пит-блогер крупно «снимает себя» и говорит в камеру. Это настоящая
// сцена приложения (introScene.js), её играет штатный слой сцен ленты (SlideScene): режиссёр, рот по озвучке, облачко реплики, пауза
// по тапу, чип звука, замороженный кадр у соседа и на слабом устройстве — всё как у сцен-роликов. Абзаца текста поверх нет.
// «Играем» — на месте и в стиле «Изучить фразу» (.feedLearnBtn); «Не сейчас» — ссылкой над ней. Слайд можно пролистать.
// module.intro — { variant: 'invite' | 'again' | 'later', onPlay, onLater } (useIntroFlow().feed.slide через feed/useIntroFeed.js).
export default function IntroFeedSlide({
  module: mod, slideKey, active = false, near = false, tabVisible = true,
  soundOn = false, soundEverOn = false, onSoundOn, onSoundOff, onLock,
}) {
  const s = mod.intro ?? {}
  const v = slideView(s.variant)
  const scene = useIntroScene(s.variant, active || near)
  return (
    <section className="feedSlide introSelfie" data-testid="intro-slide" data-variant={s.variant} data-voiced={sceneVoiced(scene) ? '1' : '0'}>
      {scene && (
        <SlideScene
          key={s.variant} scene={scene} slideKey={slideKey} moduleId={mod.id} active={active} near={near} tabVisible={tabVisible}
          soundOn={soundOn} soundEverOn={soundEverOn} onSoundOn={onSoundOn} onSoundOff={onSoundOff} onLock={onLock}
        />
      )}
      <div className="feedPauseGuard" aria-hidden="true" />
      {v.link && <button type="button" className="introSelfieLater" onClick={s.onLater} data-testid="intro-later">{v.link}</button>}
      <button type="button" className="feedLearnBtn" onClick={s.onPlay} data-testid="intro-play">
        <Zap fill="currentColor" />
        {v.main}
      </button>
    </section>
  )
}
