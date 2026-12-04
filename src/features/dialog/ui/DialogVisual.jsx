import { memo, useEffect, useState } from 'react'
import { iconFor, isPrice, labelOf } from './dialogIcons.js'

const CHAR_MS = 26 // шаг «печати» текста подсказки

// Текст подсказки проявляется по буквам (владелец 2026-12-04). Место под весь текст занято сразу (невидимый остаток) — пузырёк не меняет размер, пока печатается.
function Typed({ text, delay = 0 }) {
  const [n, setN] = useState(0)
  useEffect(() => {
    let id = null
    const t = setTimeout(() => { id = setInterval(() => setN(v => { if (v + 1 >= text.length) clearInterval(id); return v + 1 }), CHAR_MS) }, delay)
    return () => { clearTimeout(t); clearInterval(id) }
  }, [text, delay])
  return <>{text.slice(0, n)}<span className="dlgOptRest">{text.slice(n)}</span></>
}

// Подсказки хода — пузырьки слева НАД панелью микрофона (владелец 2026-12-04): всплывают из-под панели по одному, текст печатается по буквам; ушли — плавно «лопаются».
// Что в пузырьке: картинка, английская фраза и её перевод. options — варианты ответа хода (dialogNudge.nudgeOptions: в режиме частей видны с начала хода, иначе после заминки);
// нет вариантов — одни картинки хода (turn.visual = { kind, items, labels?: false }; цена «38» — ценник). Это показ, не кнопки (отвечают голосом): тап «прожимает»
// пузырёк, а ответом не считается — onPoke зовёт Пита («не тыкай пальцем — скажи ей»). Компонент один на сцену: прошлые пузырьки держит, пока они лопаются. Только opacity/transform.
function DialogVisual({ visual = null, options = null, visible, onPoke = null }) {
  const opts = options?.length ? options : null
  const cards = opts ?? (visual?.items ?? []).slice(0, 3).map(id => ({ icon: id, text: visual.labels === false || isPrice(id) ? '' : labelOf(id), ru: '' }))
  const price = opts ? (visual?.items ?? []).find(isPrice) ?? null : null // ценник хода (счёт) показываем и при вариантах-фразах
  const id = cards.map(c => `${c.icon ?? ''}-${c.text}`).join('|')
  const [keep, setKeep] = useState({ id: '', cards: [], price: null }) // что показано сейчас (или лопается)
  if (visible && cards.length && keep.id !== id) setKeep({ id, cards, price })
  if (!keep.cards.length) return null
  return (
    <div className={`dlgSide${visible ? ' is-on' : ' is-out'}`} aria-hidden={!visible} data-count={keep.cards.length} data-testid="dialog-options" key={keep.id}>
      {keep.price && <span className="dlgSidePrice">${keep.price}</span>}
      {keep.cards.map((c, i) => {
        const icon = c.icon && !isPrice(c.icon) ? iconFor(c.icon) : null
        const wait = 420 + i * 260
        return (
          <button type="button" key={`${c.icon ?? ''}-${c.text}`} className="dlgOpt" style={{ '--i': i }} tabIndex={-1} data-popup-pass="" onClick={() => onPoke?.(c.icon ?? c.text)}>
            {isPrice(c.icon) ? <span className="dlgPrice">${c.icon}</span> : icon ? <span className="dlgIcon"><icon.C {...icon.props} /></span> : null}
            {(c.text || c.ru) && <span className="dlgOptText">{c.text && <b><Typed text={c.text} delay={wait} /></b>}{c.ru && <i><Typed text={c.ru} delay={wait + c.text.length * CHAR_MS} /></i>}</span>}
          </button>
        )
      })}
    </div>
  )
}

export default memo(DialogVisual)
