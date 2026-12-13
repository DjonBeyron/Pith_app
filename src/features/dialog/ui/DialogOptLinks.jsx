import { memo, useLayoutEffect, useRef, useState } from 'react'
import '../../../styles/dialog-links.css'

// Связи «конструкция → её продолжения» в подсказках хода (владелец 2026-12-13): от центра пилюли-начала («I'm trying to…») к левому краю каждой жёлтой пилюли-продолжения идёт
// полупрозрачная пунктирная кривая — как связи нод в канвасе. Слой лежит ПОД пилюлями (линия «выходит» из-под начала), рисуется один раз по местам пилюль в столбике
// (offset* — без учёта анимации выезда) и пересчитывается только при смене размеров столбика. Статичный SVG: в кадре меняется лишь прозрачность слоя.
function DialogOptLinks({ id }) {
  const ref = useRef(null)
  const [paths, setPaths] = useState([])
  useLayoutEffect(() => {
    const box = ref.current?.parentElement
    if (!box) return undefined
    const draw = () => {
      const stem = box.querySelector('.dlgOpt--stem')
      const next = stem ? [...box.querySelectorAll('.dlgOpt--branch')].map(b => {
        const sx = stem.offsetLeft + stem.offsetWidth / 2, sy = stem.offsetTop + stem.offsetHeight / 2, bx = b.offsetLeft, by = b.offsetTop + b.offsetHeight / 2
        return `M${sx.toFixed(1)} ${sy.toFixed(1)} C${sx.toFixed(1)} ${by.toFixed(1)} ${((sx + bx) / 2).toFixed(1)} ${by.toFixed(1)} ${bx.toFixed(1)} ${by.toFixed(1)}`
      }) : []
      setPaths(old => (old.join('|') === next.join('|') ? old : next))
    }
    draw()
    if (typeof ResizeObserver !== 'function') return undefined
    const ro = new ResizeObserver(draw)
    ro.observe(box)
    return () => ro.disconnect()
  }, [id])
  return <svg ref={ref} className="dlgLinks" aria-hidden="true">{paths.map(d => <path key={d} d={d} />)}</svg>
}

export default memo(DialogOptLinks)
