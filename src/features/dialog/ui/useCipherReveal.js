import { useCallback, useEffect, useRef, useState } from 'react'
import { cipherAt, cipherQueue, seedOf, CIPHER_FADE_MS } from './dialogCipher.js'

// Расшифровка подсказок столбика (владелец 2026-12-21). ОДИН requestAnimationFrame-цикл на весь столбик, без перерисовок React.
// Подсказка — <b> с двумя слоями одного устройства: .dlgCphReal — настоящий текст по словам ([data-w]), невидимый, держит размер пилюли; .dlgCphMask — шифр поверх, те же слова-«ячейки»
// (inline-block фиксированной ширины настоящего слова, nowrap): шифр не может перенести текст на другую строку и не меняет размер пилюли, на какой бы строке ни стояло слово.
// Пока у <b> есть data-cph — шифр виден; цикл пишет textContent слова-ячейки только при смене текста. За FADE мс до конца data-cph="end": шифр гаснет, настоящий текст проявляется (CSS opacity).
// Расшифровка идёт РОВНО ОДИН раз за показ столбика: armAll зовёт DialogVisual только на новом показе (столбик стал видимым / сменился набор), а не на переводе, тапе, раскрытии «• • •», смене round.
// На слабом устройстве (html.weak-device) и при prefers-reduced-motion эффекта нет — текст сразу.
const fxOn = () => typeof document !== 'undefined' && !document.documentElement.classList.contains('weak-device') && !window.matchMedia?.('(prefers-reduced-motion: reduce)').matches

function paint(e, t) {
  const chars = [...cipherAt(e.real, Math.max(t, 0), e.seed, e.dur)]
  e.spans.forEach(sp => {
    const text = chars.slice(sp.o, sp.o + sp.l).join('')
    if (sp.el.textContent !== text) sp.el.textContent = text
  })
}

export function useCipherReveal() {
  const rootRef = useRef(null)
  const [fx] = useState(fxOn)
  const st = useRef({ raf: 0, sched: new Map() })
  const tickRef = useRef(null)
  const tick = useCallback(() => {
    const s = st.current, now = performance.now()
    s.sched.forEach((e, b) => {
      const t = now - e.start
      if (t >= e.dur) { b.removeAttribute('data-cph'); e.spans.forEach(sp => { sp.el.textContent = '' }); s.sched.delete(b); return }
      if (t >= e.dur - CIPHER_FADE_MS && b.dataset.cph !== 'end') b.dataset.cph = 'end'
      paint(e, t)
    })
    s.raf = s.sched.size ? requestAnimationFrame(() => tickRef.current?.()) : 0
  }, [])
  useEffect(() => { tickRef.current = tick })
  /** Новый показ столбика: весь набор расшифровывается заново, по очереди. Ширины слов-ячеек меряются здесь, один раз (чтение — потом запись). */
  const armAll = useCallback(() => {
    const s = st.current
    s.sched.forEach((e, b) => b.removeAttribute('data-cph')); s.sched.clear()
    if (!fx) return
    const list = [...(rootRef.current?.querySelectorAll('b:has(> .dlgCphReal)') ?? [])].map(b => {
      const reals = [...b.querySelectorAll('.dlgCphReal [data-w]')], masks = [...b.querySelectorAll('.dlgCphMask [data-w]')]
      return { b, masks, w: reals.map(r => r.getBoundingClientRect().width) }
    })
    const plan = cipherQueue(list.map(x => [...x.b.querySelector('.dlgCphReal').textContent].length)), t0 = performance.now() // расписание всего набора: по очереди, не дольше CIPHER_TOTAL_MS
    list.forEach(({ b, masks, w }, n) => {
      masks.forEach((m, k) => { m.style.width = `${w[k]}px` })
      const real = b.querySelector('.dlgCphReal').textContent
      const e = { real, seed: seedOf(real), dur: plan[n].dur, start: t0 + plan[n].start, spans: masks.map(el => ({ el, o: +el.dataset.o, l: +el.dataset.l })) }
      b.dataset.cph = ''
      paint(e, 0)
      s.sched.set(b, e)
    })
    if (s.sched.size && !s.raf) s.raf = requestAnimationFrame(() => tickRef.current?.())
  }, [fx])
  useEffect(() => () => { cancelAnimationFrame(st.current.raf); st.current.raf = 0 }, [])
  return { rootRef, armAll }
}
