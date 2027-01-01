import { lazy, Suspense } from 'react'
import { createPortal } from 'react-dom'
import PitWindow from '../../shared/ui/PitWindow.jsx'
import { useHudPopupExit } from '../../app/hudPopupState.js'
import { lazyRetry } from '../../shared/lib/lazyRetry.js'
import { INTRO_TEXTS } from '../../shared/lib/intro/introTexts.js'
import { STORY_LINES_OF } from '../pitrace/intro/introStoryLines.js'
import useBackVoice from './useBackVoice.js'

// Слой знакомства в оболочке (ShellV2): сама игра и окно «игра не закончена — вернуться можно». Пропсы — useIntroFlow().host.
// Приглашение Пита — не здесь: это обычный слайд ленты (feed/IntroFeedSlide.jsx), плашка «Пит ждёт» — feed/IntroPlate.jsx.
//  • игра (pitrace/intro/IntroOverlay — движок, слух, звук) грузится отдельным куском по тапу «Играем»;
//  • back — человек вышел из игры досрочно: Пит объясняет, что вернуться можно и зачем (окно в едином виде shared/ui/PitWindow,
//    появление popSpringIn, скрытие hudPopOut). «Сыграть заново» открывает игру, «Позже» и тап мимо окна — закрывают.
//  • result — игра сыграна: окно итога ПОВЕРХ игры (она под ним стоит, лента спит) — реплика Пита, «Ты знаешь N из M слов», XP, если начислен,
//    приглашение «Пойдём, покажу, где живут твои слова» и одна кнопка «Пойдём»: только она (или тап мимо окна — то же самое) ведёт во вкладку «Моя память». Сам слой никуда не уводит.
const IntroOverlay = lazy(() => lazyRetry(() => import('../pitrace/intro/IntroOverlay.jsx'), 'intro'))

// Окно итога стоит в body — как и сам слой игры (он остаётся под окном, чтобы лента не проснулась): иначе оно оказалось бы ПОД игрой
const portal = node => (typeof document === 'undefined' ? node : createPortal(node, document.body))

export default function IntroHost({ overlay, ready, api, onSaid, onDone, onClose, back = false, onBackPlay, onBackClose, result = null, onResultNext }) {
  const { shown, closing } = useHudPopupExit(!!back)
  useBackVoice(!!back)
  useBackVoice(!!result, { says: STORY_LINES_OF.resultGo }) // Пит зовёт во вкладку голосом; не озвучено — окно молчит, текст на экране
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
      {result && portal(
        <div className="introResult" onClick={onResultNext}>
          <PitWindow variant="sheet" testid="intro-result" label="Итог игры" lines={result.lines} main={{ label: INTRO_TEXTS.go, onClick: onResultNext, testid: 'intro-result-next' }}>
            {result.xp > 0 && <p className="memStoryXp" data-testid="intro-result-xp">+{result.xp} XP за первую игру</p>}
          </PitWindow>
        </div>,
      )}
    </>
  )
}
