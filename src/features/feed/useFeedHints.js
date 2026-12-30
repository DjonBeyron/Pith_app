import { useSlowMotionHint } from './useSlowMotionHint.js'
import { useRubHint } from './useRubHint.js'
import { useBehaviorHints } from './hints/useBehaviorHints.js'

// Обучающие подсказки «Рекомендаций» одним хуком (вынесено из FeedTab.jsx): «зажми — замедли» (3-е видео, useSlowMotionHint),
// «потри фразу — появится перевод» (после пяти открытых фраз, useRubHint) и подсказки по поведению через шторку Пита
// (useBehaviorHints, B2). quiet — тихий режим первых слайдов новичка (знакомство, features/intro): эти подсказки молчат —
// на слайде уже есть одна своя (счётчики при этом идут как обычно); behaviorOn — лента на экране и схема модуля закрыта.
// → slideHints(rel) — пропсы подсказок для слайда (показываются только на активном, rel === 0)
export function useFeedHints({ activeIdx, soundReady, onSoundOn, behaviorOn = true, quiet = false }) {
  const slow = useSlowMotionHint(activeIdx, soundReady)
  const rub = useRubHint(activeIdx)
  useBehaviorHints(behaviorOn && !quiet ? activeIdx : -1, soundReady, onSoundOn)
  return rel => ({
    showSlowHint: !quiet && slow.showHint && rel === 0, onSlowHintSeen: slow.markSeenNow,
    showRubHint: !quiet && rub.showHint && rel === 0, onRubHintSeen: rub.markSeenNow, onPhraseOpened: rub.noteOpened,
  })
}
