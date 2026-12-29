import { lazy, Suspense } from 'react'
import PromptSheet from '../../shared/ui/PromptSheet.jsx'
import PromptPit from '../../app/PromptPit.jsx'
import { lazyRetry } from '../../shared/lib/lazyRetry.js'
import { invitePrompt } from './introFlow.js'

// Слой знакомства в оболочке (ShellV2): приглашение Пита в ленте и сама игра. Пропсы — useIntroFlow().host.
//  • приглашение — та же шторка, что у вопросов Пита (shared/ui/PromptSheet + Пит за карточкой), но мимо общего бюджета
//    вопросов (тот не показывает ничего первые 20 с и считает лимиты): знакомство зовём сразу. «Играем» открывает игру,
//    «Не сейчас» и крестик — отказ (шторка сама показывает ответ Пита «Хорошо, напомню тебе позже» 3 с);
//  • игра (pitrace/intro/IntroOverlay — движок, слух, звук) грузится отдельным куском по тапу «Играем».
//    Крестик на заставке игры есть всегда: он возвращает к приглашению (замок ленты при этом остаётся).
const IntroOverlay = lazy(() => lazyRetry(() => import('../pitrace/intro/IntroOverlay.jsx'), 'intro'))

export default function IntroHost({ invite, again, onPlay, onDecline, overlay, ready, api, onSaid, onDone, onClose }) {
  return (
    <>
      <PromptSheet
        prompt={invite ? invitePrompt(again) : null}
        onAnswer={id => (id === 'play' ? onPlay() : onDecline())}
        onDismiss={onDecline}
        pit={<PromptPit />}
      />
      {overlay && (
        <Suspense fallback={null}>
          <IntroOverlay ready={ready} deps={{ api }} onSaid={onSaid} onDone={onDone} onClose={onClose} />
        </Suspense>
      )}
    </>
  )
}
