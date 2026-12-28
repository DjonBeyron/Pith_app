import { useCallback, useRef } from 'react'
import { glossOf } from '../engine/dialogGloss.js'
import { isSampleCopy } from '../data/sampleCopy.js'
import { MIKAFE_PARTS } from '../engine/mikafeParts.js'

// Тап по слову в облачке Мии (владелец 2026-12-21): Пит показывает перевод ИМЕННО этого слова — маленькой плашкой «слово — перевод» (PitToasts, word), а слово в облачке, пока плашка на экране, выделено цветом.
// Перевод всей фразы по тапу убран. Словарик — dialog.gloss; у настоящей копии образца «Микафе» (его id и его ходы) без слова — словарик из кода (как список дел). Перевода нет — ничего не показываем (не выдумываем).

/** Нажатое слово → { word, text } | null */
export function wordTipOf(dialog, raw) {
  const word = String(raw ?? '').trim().replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, '')
  const ru = word ? glossOf(dialog, word) || (isSampleCopy(dialog) ? glossOf(MIKAFE_PARTS, word) : '') : ''
  return ru ? { word, text: `${word} — ${ru}` } : null
}

/** Ближайшее к пальцу слово облачка (не дальше NEAR px): облачко лежит под слоем сцены — попадание считаем по рамкам */
const NEAR = 14
function tokenAt(root, x, y) {
  const far = r => Math.hypot(Math.max(r.left - x, 0, x - r.right), Math.max(r.top - y, 0, y - r.bottom))
  const best = [...root.querySelectorAll('.dlgScene .dlgBubble:not(.dlgBubble--out) .dlgTok')].map(el => ({ el, d: far(el.getBoundingClientRect()) })).sort((a, b) => a.d - b.d)[0]
  return best && best.d <= NEAR ? best.el : null
}

/** { tap(e) — клик по сцене, onWord(id | null) — какая плашка слова сейчас на экране (PitToasts): выделение снимается вместе с ней } */
export function useWordTip({ dialog, rootRef, onTip }) {
  const marked = useRef(null)
  const clear = useCallback(() => { marked.current?.removeAttribute('data-mark'); marked.current = null }, [])
  const tap = useCallback(e => {
    const el = rootRef.current && tokenAt(rootRef.current, e.clientX, e.clientY)
    const tip = el && wordTipOf(dialog, el.textContent)
    if (!tip) return
    clear(); el.setAttribute('data-mark', ''); marked.current = el
    onTip(tip)
  }, [dialog, rootRef, onTip, clear])
  const onWord = useCallback(id => { if (id == null) clear() }, [clear])
  return { tap, onWord }
}
