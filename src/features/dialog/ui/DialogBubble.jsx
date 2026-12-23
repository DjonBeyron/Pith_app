import { memo, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { tokensOf, tokenStarts, shownAt } from './dialogTyping.js'
import { sentencesOf, splitSentenceText } from './bubbleSentences.js'

// Облачко Мии (над головой): появляется сразу со всем текстом, но тусклым (владелец 2026-12-19); слова разгораются СИНХРОННО с голосом — по таймингам озвучки от момента, когда звук реально пошёл (startedAt, performance.now()); нет таймингов —
// сразу весь текст. Хвостик — короткий SVG-контур со скруглённым кончиком и плавным примыканием к облачку (владелец 2026-12-03). Появляется «пружинкой» (popSpringIn, pop-spring.css — стандарт приложения для окон; стили .dlgBubble в dialog-screen.css). Классы облачка сцены (.scn-bubble) те же,
// Поэтому положение и вид как у штатного; штатное облачко сцены отключено (display 'none'). Лежит внутри .scn (children SceneRenderer).
function DialogBubble({ name = '', text = '', words = null, duration = null, startedAt = null, rate = 1, clock = null, over = false, next = false, ru = '', trOn = false, out = false, back = '' }) { // clock() → секунда звука реплики сейчас | null: слова идут по часам самого звука (пауза, подвисание, медленный темп — без расхождения); over — реплика доиграла
  const tokens = useMemo(() => tokensOf(text), [text])
  const starts = useMemo(() => tokenStarts(tokens, words, duration), [tokens, words, duration])
  const [shown, setShown] = useState(0)
  useEffect(() => {
    if (!starts) { setShown(tokens.length); return undefined } // eslint-disable-line react-hooks/set-state-in-effect
    if (over) { setShown(tokens.length); return undefined }
    if (clock) { // по часам звука; опрос снимается, когда все слова на экране
      const id = setInterval(() => { const t = clock(), ms = t != null ? t * 1000 : startedAt != null ? (performance.now() - startedAt) * rate : null; if (ms == null) return; const n = shownAt(starts, ms); // часы звука молчат (реплика пошла запасным путём) — слова идут по времени от старта, а не ждут конца реплики (журнал владельца 2026-12-18)
        setShown(p => Math.max(p, n)); if (n >= starts.length) clearInterval(id) }, 50)
      return () => clearInterval(id)
    }
    if (startedAt == null) return undefined
    const timers = starts.map((ms, i) => setTimeout(() => setShown(n => Math.max(n, i + 1)), Math.max(0, ms / rate - (performance.now() - startedAt))))
    return () => timers.forEach(clearTimeout)
  }, [starts, startedAt, tokens.length, rate, clock, over])
  const all = !starts || shown >= tokens.length
  // Облачко — по ширине самой длинной строки (владелец 2026-12-09: «справа пустота»): блок с переносом слов всегда растягивается до max-width, а строки короче него, и справа остаётся пусто.
  // Невидимые слова место занимают (opacity), поэтому ширину можно снять сразу по полному тексту: замеряем рамки строк текста и имени (Range, у переноса — по одной на строку), ставим width; текст внутри — по центру (CSS)
  const ref = useRef(null)
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return undefined
    const fit = () => {
      // замер — в спокойном состоянии: анимации появления/скрытия идут через scale (в начале — ноль), рамки при этом нулевые. На время замера ставим их в кадр без искажения и возвращаем обратно
      const anims = (el.getAnimations?.() ?? []).filter(an => an.animationName), at = anims.map(an => an.currentTime) // только CSS-анимации: переход ширины трогать нельзя — отменённый переход, которому вернули время, «оживает» на паузе и держит старую ширину
      for (const an of anims) { try { an.currentTime = an.animationName === 'dlgBubDeflate' ? 0 : Math.max(0, an.effect.getComputedTiming().endTime - 1) } catch { /* не CSS-анимация */ } }
      try { measure() } finally { anims.forEach((an, i) => { try { if (an.playState !== 'idle') an.currentTime = at[i] } catch { /* уже снята */ } }) }
    }
    const measure = () => {
      // Ширина — по английскому тексту (пустоты по бокам нет); перевод включён — облачко раздувается до ширины перевода и сдувается обратно, когда его выключили (владелец 2026-12-19). Меняется плавно (transition в CSS)
      const prevW = el.style.width, tr = el.querySelector('.dlgBubTr')
      el.style.transition = 'none'; el.style.width = ''
      if (tr) tr.style.display = 'none'
      const ow = el.offsetWidth, sc = ow ? el.getBoundingClientRect().width / ow : 0 // масштаб экрана к единицам сцены (сцена увеличена, облачко «пружинит»)
      const range = document.createRange()
      const span = sel => { let l = Infinity, r = -Infinity; for (const n of el.querySelectorAll(sel)) { range.selectNodeContents(n); for (const q of range.getClientRects()) if (q.width) { l = Math.min(l, q.left); r = Math.max(r, q.right) } } return r > l ? r - l : 0 }
      // Две и больше фраз — каждая с новой строки, если КАЖДАЯ помещается в облачко одной строкой (владелец 2026-12-21); иначе обычный перенос
      const sents = el.querySelectorAll('.scn-bubble__text .dlgSent')
      delete el.dataset.split
      if (sc && sents.length > 1) {
        el.dataset.split = ''
        const lines = s => new Set([...s.querySelectorAll('.dlgTok')].flatMap(n => { range.selectNodeContents(n); return [...range.getClientRects()].filter(q => q.width).map(q => Math.round(q.top / (4 * sc))) })).size
        if ([...sents].some(s => lines(s) > 1)) delete el.dataset.split
      }
      const text = sc ? span('.dlgTok, .scn-bubble__name') : 0 // по словам, а не по блокам: блок-фраза занимает всю ширину
      if (tr) tr.style.display = ''
      const all = text && tr && trOn ? Math.max(text, span('.dlgBubTr .dlgSent')) : text
      el.style.width = prevW
      if (!all) { el.style.transition = ''; return }
      const cs = getComputedStyle(el), pad = cs.boxSizing === 'border-box' ? parseFloat(cs.paddingLeft) + parseFloat(cs.paddingRight) : 0
      const w = Math.ceil(all / sc + pad) + 1
      const first = !prevW // первый замер облачка: ширина и сдвиг встают сразу, без перехода — иначе облачко и хвостик «ехали» вбок, пока оно раздувалось (владелец 2026-12-19: «перед концом анимации что-то дёргается»)
      if (first) el.classList.add('is-snap'); else { void el.offsetWidth; el.style.transition = '' } // прежняя ширина на месте — новая приходит переходом
      el.style.width = `${w}px`
      const head = el.querySelector('.dlgBubProbe')?.offsetWidth ?? 0 // расстояние от правого края облачка до оси головы Мии
      el.style.setProperty('--bub-shift', `${Math.max(0, Math.round(head - w / 2))}px`) // короткая реплика — по центру над головой, а не у правого края (владелец 2026-12-18)
      if (first) { void el.offsetWidth; el.style.transition = ''; el.classList.remove('is-snap') }
    }
    fit()
    window.addEventListener('resize', fit)
    document.fonts?.ready?.then(fit)
    const root = el.closest('.dlg'), mo = root && typeof MutationObserver !== 'undefined' ? new MutationObserver(fit) : null // шрифт облачка в единицах сцены зависит от --dlg-k (useSceneFit пишет его в style корня после монтажа и при смене размеров)
    mo?.observe(root, { attributes: true, attributeFilter: ['style'] })
    return () => { window.removeEventListener('resize', fit); mo?.disconnect() }
  }, [text, name, ru, trOn]) // перевод расширяет облачко: одной строкой, пока влезает в max-width (владелец 2026-12-18)
  return (
    <div ref={ref} className={`scn-bubble scn-bubble--c dlgBubble${next ? ' dlgBubble--next' : ''}${out ? ' dlgBubble--out' : ''}${back ? ` dlgBubble--back${back}` : ''}`} role={out ? undefined : 'status'} aria-live={out ? undefined : 'polite'} aria-label={out ? undefined : text} aria-hidden={out || undefined}>
      {name && <div className="scn-bubble__name">{name}</div>}
      <div className="scn-bubble__text" aria-hidden="true">
        {sentencesOf(tokens).map((ix, k) => <span key={k} className="dlgSent">{ix.map(i => <span key={i} className={all || i < shown ? 'dlgTok is-on' : 'dlgTok'}>{tokens[i]}{' '}</span>)}</span>)}
      </div>
      {ru && <div className={`dlgBubTr${trOn ? ' is-on' : ''}`} aria-hidden="true"><span>{splitSentenceText(ru).map((s, k) => <span key={k} className="dlgSent">{s}{' '}</span>)}</span></div>}
      <i className="dlgBubProbe" aria-hidden="true" />
      <span className="scn-bubble__tail" aria-hidden="true"><svg viewBox="0 0 26 16" preserveAspectRatio="none"><path d="M0 0 H26 C22 0 20.5 1.2 19 3.6 L14.8 13.6 C14 15.6 12 15.6 11.2 13.6 L7 3.6 C5.5 1.2 4 0 0 0 Z" fill="#fff" /></svg></span>
    </div>
  )
}

export default memo(DialogBubble)
