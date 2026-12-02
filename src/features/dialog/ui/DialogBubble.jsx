import { memo, useEffect, useMemo, useState } from 'react'
import { tokensOf, tokenStarts } from './dialogTyping.js'

// Облачко Мии (над головой): слова проявляются СИНХРОННО с голосом — по таймингам озвучки от момента, когда звук реально пошёл (startedAt, performance.now()); нет таймингов —
// сразу весь текст. Появляется «пружинкой» (popSpringIn, pop-spring.css — стандарт приложения для окон; стили .dlgBubble в dialog-screen.css). Классы облачка сцены (.scn-bubble) те же,
// поэтому положение и вид как у штатного; штатное облачко сцены отключено (display 'none'). Лежит внутри .scn (children SceneRenderer).
function DialogBubble({ name = '', text = '', words = null, duration = null, startedAt = null, rate = 1 }) {
  const tokens = useMemo(() => tokensOf(text), [text])
  const starts = useMemo(() => tokenStarts(tokens, words, duration), [tokens, words, duration])
  const [shown, setShown] = useState(0)
  useEffect(() => {
    if (!starts) { setShown(tokens.length); return undefined } // eslint-disable-line react-hooks/set-state-in-effect
    if (startedAt == null) return undefined
    const timers = starts.map((ms, i) => setTimeout(() => setShown(n => Math.max(n, i + 1)), Math.max(0, ms / rate - (performance.now() - startedAt))))
    return () => timers.forEach(clearTimeout)
  }, [starts, startedAt, tokens.length, rate])
  const all = !starts || shown >= tokens.length
  return (
    <div className="scn-bubble scn-bubble--c dlgBubble" role="status" aria-live="polite" aria-label={text}>
      {name && <div className="scn-bubble__name">{name}</div>}
      <div className="scn-bubble__text" aria-hidden="true">
        {tokens.map((t, i) => <span key={i} className={all || i < shown ? 'dlgTok is-on' : 'dlgTok'}>{t}{' '}</span>)}
      </div>
      <span className="scn-bubble__tail" aria-hidden="true" />
    </div>
  )
}

export default memo(DialogBubble)
