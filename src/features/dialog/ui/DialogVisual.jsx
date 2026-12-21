import { memo, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { useCipherReveal } from './useCipherReveal.js'
// Текст подсказки сначала зашифрован и расшифровывается по очереди (владелец 2026-12-21, useCipherReveal.js); прежде (2026-12-10: «сразу должен быть напечатан») был виден сразу.
import { iconFor, isPrice, labelOf } from './dialogIcons.js'
import DialogOptLinks from './DialogOptLinks.jsx'
import { EMPTY_HINTS, syncHints } from './dialogHintsState.js'
import '../../../styles/dialog-hints.css'

const REVEAL_MS = 7000 // сказанное в репетиции само: английский в подсказке открывается сам после такой паузы (или по тапу)

// Один пузырёк. known — ответ уже говорили сами в «Репетиции заказа»: сначала виден только смысл (картинка и перевод), английский — «…» до тапа или паузы REVEAL_MS (тогда тап — не «тыканье», а просьба показать).
function OptCard({ c, i, onPoke, trOn, arm }) {
  const icon = c.icon && !isPrice(c.icon) ? iconFor(c.icon) : null
  const [open, setOpen] = useState(!c.known)
  const bRef = useRef(null), was = useRef(open)
  useLayoutEffect(() => { if (open && !was.current) arm?.(bRef.current); was.current = open }, [open, arm]) // раскрылась тапом или паузой — расшифровывается
  useEffect(() => { if (open) return undefined; const t = setTimeout(() => setOpen(true), REVEAL_MS); return () => clearTimeout(t) }, [open])
  return (
    <button type="button" className={`dlgOpt${c.stem ? ' dlgOpt--stem' : c.branch ? ' dlgOpt--branch' : ''}`} style={{ '--i': i }} tabIndex={-1} data-popup-pass="" data-hid={open ? undefined : ''} onClick={() => (open ? onPoke?.(c.icon ?? c.text) : setOpen(true))}>
      {isPrice(c.icon) ? <span className="dlgPrice">${c.icon}</span> : icon ? <span className="dlgIcon"><icon.C {...icon.props} /></span> : null}
      {(c.text || c.ru) && <span className="dlgOptText">{c.text && (open ? <b ref={bRef}><span className="dlgCphReal">{c.text}</span><span className="dlgCphMask" aria-hidden="true" /></b> : <b className="dlgOptDots">• • •</b>)}{c.ru && <i>{c.ru}</i>}{c.tr && c.tr !== c.ru && <span className="dlgOptTr" aria-hidden={!trOn}><span><i>{c.tr}</i></span></span>}</span>}
    </button>
  )
}

// Подсказки хода — строки во всю ширину между краем панели микрофона и дальним краем столешницы (владелец 2026-12-10): выезжают из-за фона панели по одному, с паузой между строками; ушли — плавно «лопаются».
// Что в пузырьке: картинка и английская фраза (перевод — только вне режима частей). options — варианты ответа хода (dialogNudge.nudgeOptions: в режиме частей видны с начала хода, иначе после заминки);
// нет вариантов — одни картинки хода (turn.visual = { kind, items, labels?: false }; цена «38» — ценник). Это показ, не кнопки (отвечают голосом): тап «прожимает»
// пузырёк, а ответом не считается — onPoke зовёт Пита («не тыкай пальцем — скажи ей»). Компонент один на сцену: прошлые пузырьки держит, пока они лопаются. Только opacity/transform.
function DialogVisual({ visual = null, options = null, visible, onPoke = null, round = '', trOn: trAsk = false }) { // trAsk — перевод открыт кнопкой на панели (DialogTrButton)
  const opts = options?.length ? options : null
  const cards = opts ?? (visual?.items ?? []).slice(0, 3).map(id => ({ icon: id, text: visual.labels === false || isPrice(id) ? '' : labelOf(id), ru: '' }))
  const price = opts ? (visual?.items ?? []).find(isPrice) ?? null : null // ценник хода (счёт) показываем и при вариантах-фразах
  const id = cards.map(c => `${c.icon ?? ''}-${c.text}`).join('|')
  const [keep, setKeep] = useState(EMPTY_HINTS) // что показано сейчас (или лопается) и открыт ли перевод — сбрасывается при каждом новом появлении (dialogHintsState.js)
  const next = syncHints(keep, { visible, id, cards, price, round })
  if (next !== keep) setKeep(next)
  const hasTr = next.cards.some(c => c.tr && c.tr !== c.ru), trOn = hasTr && trAsk && next.vis
  const { rootRef, arm, armAll } = useCipherReveal()
  useLayoutEffect(() => { if (visible && next.cards.length) armAll() }, [visible, next.id, next.round, next.cards.length, armAll]) // столбик показан — подсказки расшифровываются по очереди (useCipherReveal.js)
  if (!next.cards.length) return null
  const tree = next.cards.some(c => c.stem) && next.cards.some(c => c.branch) // конструкция с продолжениями: начало слева, продолжения справа, между ними пунктир (DialogOptLinks)
  return (
    <div className={`dlgSide${tree ? ' dlgSide--tree' : ''}${trOn ? ' is-tr' : ''}${visible ? ' is-on' : ' is-out'}`} aria-hidden={!visible} data-count={next.cards.length} style={{ '--n': next.cards.length }} data-testid="dialog-options" key={next.id} ref={rootRef}>
      {tree && <DialogOptLinks id={next.id} />}
      {next.price && <span className="dlgSidePrice">${next.price}</span>}
      {next.cards.map((c, i) => <OptCard key={`${c.icon ?? ''}-${c.text}`} c={c} i={i} onPoke={onPoke} trOn={trOn} arm={arm} />)}
    </div>
  )
}

export default memo(DialogVisual)
