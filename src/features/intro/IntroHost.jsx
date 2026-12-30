import { lazy, Suspense } from 'react'
import PitWindow from '../../shared/ui/PitWindow.jsx'
import { useHudPopupExit } from '../../app/hudPopupState.js'
import { lazyRetry } from '../../shared/lib/lazyRetry.js'
import { INTRO_TEXTS } from '../../shared/lib/intro/introTexts.js'

// Слой знакомства в оболочке (ShellV2): сама игра и окно «игра не закончена — вернуться можно». Пропсы — useIntroFlow().host.
// Приглашение Пита — не здесь: это обычный слайд ленты (feed/IntroFeedSlide.jsx), плашка «Пит ждёт» — feed/IntroPlate.jsx.
//  • игра (pitrace/intro/IntroOverlay — движок, слух, звук) грузится отдельным куском по тапу «Играем»;
//  • back — человек вышел из игры досрочно: Пит объясняет, что вернуться можно и зачем (окно в едином виде shared/ui/PitWindow,
//    появление popSpringIn, скрытие hudPopOut). «Сыграть заново» открывает игру, «Позже» и тап мимо окна — закрывают.
const IntroOverlay = lazy(() => lazyRetry(() => import('../pitrace/intro/IntroOverlay.jsx'), 'intro'))

export default function IntroHost({ overlay, ready, api, onSaid, onDone, onClose, back = false, onBackPlay, onBackClose }) {
  const { shown, closing } = useHudPopupExit(!!back)
  return (
    <>
      {shown && (
        <div onClick={closing ? undefined : onBackClose}>
          <PitWindow
            variant="sheet" testid="intro-back" closing={closing} lines={INTRO_TEXTS.aborted}
            main={{ label: INTRO_TEXTS.playAgain, onClick: onBackPlay, testid: 'intro-back-play' }}
            link={{ label: INTRO_TEXTS.backLater, onClick: onBackClose, testid: 'intro-back-later' }}
          />
        </div>
      )}
      {overlay && (
        <Suspense fallback={null}>
          <IntroOverlay ready={ready} deps={{ api }} onSaid={onSaid} onDone={onDone} onClose={onClose} />
        </Suspense>
      )}
    </>
  )
}
