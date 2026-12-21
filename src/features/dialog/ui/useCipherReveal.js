import { useCallback, useEffect, useRef, useState } from 'react'
import { cipherAt, cipherDur, seedOf, CIPHER_GAP_MS, CIPHER_LEAD_MS } from './dialogCipher.js'

// Расшифровка подсказок столбика (владелец 2026-12-21). ОДИН requestAnimationFrame-цикл на весь столбик, без перерисовок React: каждая подсказка — <b> с двумя слоями
// (.dlgCphReal — настоящий текст, невидимый, держит ширину пилюли; .dlgCphMask — шифр поверх). Пока у <b> есть data-cph — шифр виден; цикл пишет textContent маски только при смене текста
// и снимает data-cph, когда подсказка расшифрована. Подсказки идут по очереди (порядок DOM = порядок показа; у «дерева» начало фразы раньше веток).
// На слабом устройстве (html.weak-device) и при prefers-reduced-motion эффекта нет — текст сразу.
const fxOn = () => typeof document !== 'undefined' && !document.documentElement.classList.contains('weak-device') && !window.matchMedia?.('(prefers-reduced-motion: reduce)').matches

export function useCipherReveal() {
  const rootRef = useRef(null)
  const [fx] = useState(fxOn)
  const st = useRef({ raf: 0, qEnd: 0, sched: new WeakMap() })
  const tickRef = useRef(null)
  const tick = useCallback(() => {
    const s = st.current, now = performance.now()
    const nodes = rootRef.current?.querySelectorAll('b[data-cph]') ?? []
    nodes.forEach(b => {
      const real = b.firstChild?.textContent ?? '', mask = b.lastChild
      let e = s.sched.get(b)
      if (!e) {
        const start = Math.max(now + CIPHER_LEAD_MS, s.qEnd ? s.qEnd + CIPHER_GAP_MS : 0), dur = cipherDur(real.length)
        e = { start, dur, seed: seedOf(real) }
        s.qEnd = start + dur
        s.sched.set(b, e)
      }
      const t = now - e.start
      if (t >= e.dur) { b.removeAttribute('data-cph'); mask.textContent = ''; s.sched.delete(b); return }
      const text = cipherAt(real, Math.max(t, 0), e.seed, e.dur)
      if (mask.textContent !== text) mask.textContent = text
    })
    s.raf = nodes.length ? requestAnimationFrame(() => tickRef.current?.()) : 0
  }, [])
  useEffect(() => { tickRef.current = tick })
  const start = useCallback(() => { if (!st.current.raf) st.current.raf = requestAnimationFrame(tick) }, [tick])
  /** подсказка (<b>) открылась позже (тап по «• • •»): расшифровать её */
  const arm = useCallback(b => { if (!fx || !b) return; b.dataset.cph = ''; st.current.sched.delete(b); start() }, [fx, start])
  /** столбик показан (снова): весь набор расшифровывается заново, по очереди */
  const armAll = useCallback(() => {
    if (!fx) return
    const s = st.current
    s.qEnd = 0
    rootRef.current?.querySelectorAll('b:has(> .dlgCphReal)').forEach(b => { b.dataset.cph = ''; s.sched.delete(b) })
    start()
  }, [fx, start])
  useEffect(() => () => { cancelAnimationFrame(st.current.raf); st.current.raf = 0 }, [])
  return { rootRef, arm, armAll, fx }
}
