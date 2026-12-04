import { memo } from 'react'
import { iconFor, isPrice, labelOf } from './dialogIcons.js'

// «Меню» хода — столбик СЛЕВА от Мии (владелец 2026-12-04): Мия отъезжает вправо (data-side на корне экрана, dialog-screen.css), а слева встают опоры — что можно сказать:
// картинка, английская фраза и её перевод. options — варианты ответа хода (dialogNudge.nudgeOptions: в режиме частей видны с начала хода, иначе после заминки);
// нет вариантов — показываются одни картинки хода (turn.visual = { kind, items, labels?: false }; цена «38» — ценник). Это показ, не кнопки (отвечают голосом): тап «прожимает»
// карточку, а ответом не считается — onPoke зовёт Пита («не тыкай пальцем — скажи ей»). Появляются в очередь ученика (visible), по одной снизу вверх. Только opacity/transform.
function DialogVisual({ visual = null, options = null, visible, onPoke = null }) {
  const opts = options?.length ? options : null
  const cards = opts ?? (visual?.items ?? []).slice(0, 3).map(id => ({ icon: id, text: visual.labels === false || isPrice(id) ? '' : labelOf(id), ru: '' }))
  const price = (visual?.items ?? []).find(isPrice) // ценник хода (счёт) показываем и при вариантах-фразах
  if (!cards.length) return null
  return (
    <div className={`dlgSide${visible ? ' is-on' : ''}`} aria-hidden={!visible} data-kind={visual?.kind} data-count={cards.length} data-testid="dialog-options">
      {opts && price && <span className="dlgSidePrice">${price}</span>}
      {cards.map((c, i) => {
        const icon = c.icon && !isPrice(c.icon) ? iconFor(c.icon) : null
        return (
          <button type="button" key={`${c.icon ?? ''}-${c.text}`} className="dlgOpt" style={{ '--i': i }} tabIndex={-1} data-popup-pass="" onClick={() => onPoke?.(c.icon ?? c.text)}>
            {isPrice(c.icon) ? <span className="dlgPrice">${c.icon}</span> : icon ? <span className="dlgIcon"><icon.C {...icon.props} /></span> : null}
            {(c.text || c.ru) && <span className="dlgOptText">{c.text && <b>{c.text}</b>}{c.ru && <i>{c.ru}</i>}</span>}
          </button>
        )
      })}
    </div>
  )
}

export default memo(DialogVisual)
