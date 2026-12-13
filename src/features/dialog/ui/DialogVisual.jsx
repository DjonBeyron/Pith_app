import { memo, useEffect, useState } from 'react'
// Текст подсказки виден сразу целиком (владелец 2026-12-10: «сразу должен быть напечатан»), печати по буквам нет.
import { iconFor, isPrice, labelOf } from './dialogIcons.js'
import DialogOptLinks from './DialogOptLinks.jsx'

const REVEAL_MS = 7000 // сказанное в репетиции само: английский в подсказке открывается сам после такой паузы (или по тапу)

// Один пузырёк. known — ответ уже говорили сами в «Репетиции заказа»: сначала виден только смысл (картинка и перевод), английский — «…» до тапа или паузы REVEAL_MS (тогда тап — не «тыканье», а просьба показать).
function OptCard({ c, i, onPoke }) {
  const icon = c.icon && !isPrice(c.icon) ? iconFor(c.icon) : null
  const [open, setOpen] = useState(!c.known)
  useEffect(() => { if (open) return undefined; const t = setTimeout(() => setOpen(true), REVEAL_MS); return () => clearTimeout(t) }, [open])
  return (
    <button type="button" className={`dlgOpt${c.stem ? ' dlgOpt--stem' : c.branch ? ' dlgOpt--branch' : ''}`} style={{ '--i': i }} tabIndex={-1} data-popup-pass="" data-hid={open ? undefined : ''} onClick={() => (open ? onPoke?.(c.icon ?? c.text) : setOpen(true))}>
      {isPrice(c.icon) ? <span className="dlgPrice">${c.icon}</span> : icon ? <span className="dlgIcon"><icon.C {...icon.props} /></span> : null}
      {(c.text || c.ru) && <span className="dlgOptText">{c.text && (open ? <b>{c.text}</b> : <b className="dlgOptDots">• • •</b>)}{c.ru && <i>{c.ru}</i>}</span>}
    </button>
  )
}

// Подсказки хода — строки во всю ширину между краем панели микрофона и дальним краем столешницы (владелец 2026-12-10): выезжают из-за фона панели по одному, с паузой между строками; ушли — плавно «лопаются».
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
  const tree = keep.cards.some(c => c.stem) && keep.cards.some(c => c.branch) // конструкция с продолжениями: начало слева, продолжения справа, между ними пунктир (DialogOptLinks)
  return (
    <div className={`dlgSide${tree ? ' dlgSide--tree' : ''}${visible ? ' is-on' : ' is-out'}`} aria-hidden={!visible} data-count={keep.cards.length} style={{ '--n': keep.cards.length }} data-testid="dialog-options" key={keep.id}>
      {tree && <DialogOptLinks id={keep.id} />}
      {keep.price && <span className="dlgSidePrice">${keep.price}</span>}
      {keep.cards.map((c, i) => <OptCard key={`${c.icon ?? ''}-${c.text}`} c={c} i={i} onPoke={onPoke} />)}
    </div>
  )
}

export default memo(DialogVisual)
