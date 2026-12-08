import { memo, useEffect, useMemo, useState } from 'react'
import { History } from 'lucide-react'
import { tokensOf, tokenStarts, shownAt } from './dialogTyping.js'

// Облачко Мии (над головой): слова проявляются СИНХРОННО с голосом — по таймингам озвучки от момента, когда звук реально пошёл (startedAt, performance.now()); нет таймингов —
// сразу весь текст. Хвостик — короткий SVG-контур со скруглённым кончиком и плавным примыканием к облачку (владелец 2026-12-03). Появляется «пружинкой» (popSpringIn, pop-spring.css — стандарт приложения для окон; стили .dlgBubble в dialog-screen.css). Классы облачка сцены (.scn-bubble) те же,
// prev — до трёх прошлых реплик Мии [{ text }]: показываются ТОЛЬКО когда история открыта кнопкой-переключателем на углу облачка (hist; тап ловит экран по рамке кнопки): лежат над облачком
// «уходящими вверх» (чем старше, тем мельче и тусклее, .dlgBubHist); слова в них тоже нажимаются (перевод даёт Пит).
// Поэтому положение и вид как у штатного; штатное облачко сцены отключено (display 'none'). Лежит внутри .scn (children SceneRenderer).
function DialogBubble({ name = '', text = '', words = null, duration = null, startedAt = null, rate = 1, prev = null, hist = false, clock = null, over = false }) { // clock() → секунда звука реплики сейчас | null: слова идут по часам самого звука (пауза, подвисание, медленный темп — без расхождения); over — реплика доиграла
  const tokens = useMemo(() => tokensOf(text), [text])
  const starts = useMemo(() => tokenStarts(tokens, words, duration), [tokens, words, duration])
  const [shown, setShown] = useState(0)
  useEffect(() => {
    if (!starts) { setShown(tokens.length); return undefined } // eslint-disable-line react-hooks/set-state-in-effect
    if (over) { setShown(tokens.length); return undefined }
    if (startedAt == null) return undefined
    if (clock) { // по часам звука; опрос снимается, когда все слова на экране
      const id = setInterval(() => { const t = clock(); if (t == null) return; const n = shownAt(starts, t * 1000); setShown(p => Math.max(p, n)); if (n >= starts.length) clearInterval(id) }, 50)
      return () => clearInterval(id)
    }
    const timers = starts.map((ms, i) => setTimeout(() => setShown(n => Math.max(n, i + 1)), Math.max(0, ms / rate - (performance.now() - startedAt))))
    return () => timers.forEach(clearTimeout)
  }, [starts, startedAt, tokens.length, rate, clock, over])
  const all = !starts || shown >= tokens.length
  return (
    <div className="scn-bubble scn-bubble--c dlgBubble" role="status" aria-live="polite" aria-label={text}>
      {prev?.length > 0 && <span className={`dlgHistBtn${hist ? ' is-on' : ''}`} aria-hidden="true" data-testid="dialog-hist-btn"><History strokeWidth={2.4} /></span>}
      {hist && prev?.length > 0 && (
        <div className="dlgBubHist" aria-hidden="true">
          {prev.map((p, i) => <p key={`${i}-${p.text}`} className="dlgBubOld" data-age={prev.length - i} data-i={i}>{tokensOf(p.text).map((t, j) => <span key={j} className="dlgTok is-on">{t}{' '}</span>)}</p>)}
        </div>
      )}
      {name && <div className="scn-bubble__name">{name}</div>}
      <div className="scn-bubble__text" aria-hidden="true">
        {tokens.map((t, i) => <span key={i} className={all || i < shown ? 'dlgTok is-on' : 'dlgTok'}>{t}{' '}</span>)}
      </div>
      <span className="scn-bubble__tail" aria-hidden="true"><svg viewBox="0 0 26 16" preserveAspectRatio="none"><path d="M0 0 H26 C22 0 20.5 1.2 19 3.6 L14.8 13.6 C14 15.6 12 15.6 11.2 13.6 L7 3.6 C5.5 1.2 4 0 0 0 Z" fill="#fff" /></svg></span>
    </div>
  )
}

export default memo(DialogBubble)
