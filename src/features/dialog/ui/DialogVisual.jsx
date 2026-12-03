import { memo, useEffect, useRef, useState } from 'react'
import { iconFor, isPrice, labelOf } from './dialogIcons.js'

// Картинки вариантов хода (turn.visual = { kind, items: ['small', 'large'], labels?: false }): 2–3 крупные карточки в сцене над панелью микрофона — показ, не кнопки
// (отвечают голосом): тап по карточке её «прожимает», а ответом не считается — onPoke зовёт Пита («не тыкай пальцем — скажи ей»). Подпись — английское слово под картинкой; labels: false убирает подписи (ход потруднее: опора только картинкой). Цена («38») — ценник.
// Появляются, когда очередь ученика (visible), мягко проявляются. Только opacity/transform.
function DialogVisual({ visual, visible, onPoke = null }) {
  const ref = useRef(null)
  const [top, setTop] = useState(null) // положение по ФАКТИЧЕСКОМУ облачку Мии (его высота зависит от числа строк): картинки прямо над ним
  useEffect(() => {
    if (!visible) return undefined
    const t = setTimeout(() => { // после «пружинки» облачка (0,45 с), иначе замер поймает масштаб анимации
      const root = ref.current?.closest('.dlg')
      const bubble = root?.querySelector('.scn-bubble')
      if (!root || !bubble || !ref.current) { setTop(-1); return }
      // Над облачком лежит история реплик Мии (до двух строк): картинки встают НАД той её частью, что ещё помещается под верхней строкой; что не поместилось — прячется (data-hist на корне, dialog-screen.css)
      const base = root.getBoundingClientRect().top, h = ref.current.offsetHeight
      const tops = [bubble, ...[...root.querySelectorAll('.dlgBubOld')].reverse()].map(el => el.getBoundingClientRect().top - base)
      let n = tops.length - 1
      while (n > 0 && tops[n] - h - 10 < 50) n--
      root.dataset.hist = String(n)
      setTop(Math.max(48, Math.round(tops[n] - h - (n ? 10 : 20)))) // зазор между «меню» и облачком — побольше (владелец 2026-12-03)
    }, 520)
    return () => { clearTimeout(t); const root = ref.current?.closest('.dlg'); if (root) delete root.dataset.hist }
  }, [visible])
  const items = (visual?.items ?? []).slice(0, 3)
  if (!items.length) return null
  const labels = visual.labels !== false
  return (
    <div ref={ref} className={`dlgVisual${visible && top !== null ? ' is-on' : ''}`} style={top !== null && top >= 0 ? { top } : undefined} aria-hidden={!visible} data-kind={visual.kind} data-count={items.length}>
      {items.map(id => {
        const icon = iconFor(id)
        return (
          <button type="button" key={id} className="dlgCard" tabIndex={-1} data-popup-pass="" onClick={() => onPoke?.(id)}>
            {isPrice(id) ? <span className="dlgPrice">${id}</span> : icon ? <span className="dlgIcon"><icon.C {...icon.props} /></span> : null}
            {labels && !isPrice(id) && <span className="dlgCardLabel">{labelOf(id)}</span>}
          </button>
        )
      })}
    </div>
  )
}

export default memo(DialogVisual)
