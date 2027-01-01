import { INTRO_TEXTS } from '../../../shared/lib/intro/introTexts.js'

// Облачко Пита-проводника: реплика шага, метка XP (только на первом шаге и только если XP начислен), «Пропустить» и «Дальше»
// (на последнем шаге — одна кнопка cta, «В ленту»). Место (place — guidePlace.js) ставится стилями: под Питом привязано верхом,
// над Питом — низом; --mg-tail — где по ширине облачка хвостик к Питу. Тап по облачку шаг не листает (листает тап мимо и кнопка).
const px = n => `${Math.round(n)}px`

export default function GuideBubble({ text, place, first = false, last = false, xp = 0, cta, onNext, onSkip }) {
  const b = place.bubble
  const style = { left: px(b.left), right: px(b.right), ...(b.top != null ? { top: px(b.top) } : { bottom: px(b.bottom) }), '--mg-tail': px(place.tailX) }
  return (
    <div className={`mgBubble mgBubble--${place.side}`} style={style} onClick={e => e.stopPropagation()}>
      <p className="mgText" aria-live="polite" data-testid="intro-story-text">{text}</p>
      {first && xp > 0 && <p className="memStoryXp" data-testid="intro-story-xp">+{xp} XP за первую игру</p>}
      <div className="mgActs">
        {!last && <button type="button" className="mgSkip" onClick={onSkip} data-testid="intro-story-skip">{INTRO_TEXTS.guideSkip}</button>}
        <button type="button" className="mgNext" onClick={onNext} data-testid={last ? 'intro-story-cta' : 'intro-story-next'}>{last ? cta : INTRO_TEXTS.guideNext}</button>
      </div>
    </div>
  )
}
