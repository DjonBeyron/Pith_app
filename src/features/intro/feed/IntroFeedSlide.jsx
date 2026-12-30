import PitWindow from '../../../shared/ui/PitWindow.jsx'
import { slideView } from './introFeed.js'
import '../../../styles/intro-feed.css'

// Слайд Пита в ленте (знакомство): обычный слайд — его можно пролистать. Пит зовёт в первую игру; после «Не сейчас» (и если
// слайд пролистали, а потом вернулись) реплика меняется: вернуться можно в любой момент и зачем это нужно.
// module.intro — { variant: 'invite' | 'again' | 'later', onPlay, onLater } (useIntroFlow().feed.slide через feed/useIntroFeed.js).
// Статичный: ни видео, ни звука, ни бесконечных анимаций.
export default function IntroFeedSlide({ module: mod }) {
  const s = mod.intro ?? {}
  const v = slideView(s.variant)
  return (
    <section className="feedSlide" data-testid="intro-slide" data-variant={s.variant}>
      <PitWindow
        variant="slide" testid="intro-slide-pit" lines={v.text}
        main={{ label: v.main, onClick: s.onPlay, testid: 'intro-play' }}
        link={v.link ? { label: v.link, onClick: s.onLater, testid: 'intro-later' } : null}
      />
    </section>
  )
}
