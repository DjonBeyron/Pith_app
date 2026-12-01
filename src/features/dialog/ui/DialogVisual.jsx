import { memo } from 'react'
import { iconFor, isPrice, labelOf } from './dialogIcons.js'

// Картинки вариантов хода (turn.visual = { kind, items: ['small', 'large'], labels?: false }): 2–3 крупные карточки в сцене над панелью микрофона — показ, не кнопки
// (отвечают голосом). Подпись — английское слово под картинкой; labels: false убирает подписи (ход потруднее: опора только картинкой). Цена («38») — ценник.
// Появляются, когда очередь ученика (visible), мягко проявляются. Только opacity/transform.
function DialogVisual({ visual, visible }) {
  const items = (visual?.items ?? []).slice(0, 3)
  if (!items.length) return null
  const labels = visual.labels !== false
  return (
    <div className={`dlgVisual${visible ? ' is-on' : ''}`} aria-hidden={!visible} data-kind={visual.kind} data-count={items.length}>
      {items.map(id => {
        const icon = iconFor(id)
        return (
          <div key={id} className="dlgCard">
            {isPrice(id) ? <span className="dlgPrice">${id}</span> : icon ? <span className="dlgIcon"><icon.C {...icon.props} /></span> : null}
            {labels && !isPrice(id) && <span className="dlgCardLabel">{labelOf(id)}</span>}
          </div>
        )
      })}
    </div>
  )
}

export default memo(DialogVisual)
