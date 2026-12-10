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

const REVEAL_MS = 7000 // сказанное в репетиции само: английский в подсказке открывается сам после такой паузы (или по тапу)

// Один пузырёк. known — ответ уже говорили сами в «Репетиции заказа»: сначала виден только смысл (картинка и перевод), английский — «…» до тапа или паузы REVEAL_MS (тогда тап — не «тыканье», а просьба показать).
function OptCard({ c, i, onPoke }) {
  const icon = c.icon && !isPrice(c.icon) ? iconFor(c.icon) : null
  const wait = 420 + i * 260
  const [open, setOpen] = useState(!c.known)
  useEffect(() => { if (open) return undefined; const t = setTimeout(() => setOpen(true), REVEAL_MS); return () => clearTimeout(t) }, [open])
  return (
    <button type="button" className="dlgOpt" style={{ '--i': i }} tabIndex={-1} data-popup-pass="" data-hid={open ? undefined : ''} onClick={() => (open ? onPoke?.(c.icon ?? c.text) : setOpen(true))}>
      {isPrice(c.icon) ? <span className="dlgPrice">${c.icon}</span> : icon ? <span className="dlgIcon"><icon.C {...icon.props} /></span> : null}
      {(c.text || c.ru) && <span className="dlgOptText">{c.text && (open ? <b><Typed text={c.text} delay={c.known ? 0 : wait} /></b> : <b className="dlgOptDots">• • •</b>)}{c.ru && <i><Typed text={c.ru} delay={c.known ? wait : wait + c.text.length * CHAR_MS} /></i>}</span>}
    </button>
  )
}

// Подсказки хода — строки во всю ширину между краем панели микрофона и дальним краем столешницы (владелец 2026-12-10): выезжают из-за фона панели по одному, текст печатается по буквам; ушли — плавно «лопаются».
// Что в пузырьке: картинка и английская фраза (перевод — только вне режима частей). options — варианты ответа хода (dialogNudge.nudgeOptions: в режиме частей видны с начала хода, иначе после заминки);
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
    <div className={`dlgSide${visible ? ' is-on' : ' is-out'}`} aria-hidden={!visible} data-count={keep.cards.length} style={{ '--n': keep.cards.length }} data-testid="dialog-options" key={keep.id}>
      {keep.price && <span className="dlgSidePrice">${keep.price}</span>}
      {keep.cards.map((c, i) => <OptCard key={`${c.icon ?? ''}-${c.text}`} c={c} i={i} onPoke={onPoke} />)}
    </div>
  )
}

export default memo(DialogVisual)
