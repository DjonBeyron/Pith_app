import { useRef } from 'react'
import { Zap, VolumeX } from 'lucide-react'
import IntroPit from './IntroPit.jsx'
import { slideView } from './introFeed.js'
import { useInviteVoice } from './useInviteVoice.js'
import '../../../styles/intro-feed.css'
import '../../../styles/intro-selfie.css'

// Слайд Пита в ленте (знакомство) — выглядит как обычный ролик, только «снимает себя» Пит: он крупно во весь экран, приглашение —
// фразой на месте фразы ролика, «Играем» — ровно на месте и в стиле кнопки «Изучить фразу» (.feedLearnBtn). Слайд можно пролистать.
// После «Не сейчас» (и если слайд пролистали, а потом вернулись) фраза меняется: вернуться можно в любой момент и зачем.
// module.intro — { variant: 'invite' | 'again' | 'later', onPlay, onLater } (useIntroFlow().feed.slide через feed/useIntroFeed.js).
// Голос — реплика каталога «Знакомство» (useInviteVoice): по звуку ленты, только на экране. Кадр Пита заморожен, двигается один рот.
export default function IntroFeedSlide({ module: mod, active = false, near = false, tabVisible = true, soundOn = false, onSoundOn }) {
  const s = mod.intro ?? {}
  const v = slideView(s.variant)
  const pitRef = useRef(null)
  const { voiced, blocked, playNow } = useInviteVoice({ variant: s.variant, warm: active || near, on: active && tabVisible, soundOn, pitRef })
  return (
    <section className="feedSlide introSelfie" data-testid="intro-slide" data-variant={s.variant}>
      <IntroPit ref={pitRef} />
      {active && voiced && (!soundOn || blocked) && (
        <button type="button" className="feedSoundChip introSelfieSound" onClick={e => { e.stopPropagation(); onSoundOn?.(); playNow() }} data-testid="intro-sound">
          <VolumeX fill="currentColor" />
          Включить звук
        </button>
      )}
      <div className="feedPhraseBlock introSelfieBlock">
        <p className="feedPhrase introSelfieText" data-testid="intro-slide-text">{v.text}</p>
        {v.link && <button type="button" className="introSelfieLater" onClick={s.onLater} data-testid="intro-later">{v.link}</button>}
      </div>
      <button type="button" className="feedLearnBtn" onClick={s.onPlay} data-testid="intro-play">
        <Zap fill="currentColor" />
        {v.main}
      </button>
    </section>
  )
}
