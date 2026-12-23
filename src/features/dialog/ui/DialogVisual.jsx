import { memo, useEffect, useLayoutEffect, useState } from 'react'
import { useCipherReveal } from './useCipherReveal.js'
import { splitModuleWords, isAgree, wordSet } from './dialogHintWords.js'
import { MIKAFE_LESSON } from '../lesson/mikafeLesson.js'
// Текст подсказки сначала зашифрован и расшифровывается по очереди (владелец 2026-12-21, useCipherReveal.js); прежде (2026-12-10: «сразу должен быть напечатан») был виден сразу.
import { iconFor, isPrice, labelOf } from './dialogIcons.js'
import DialogOptLinks from './DialogOptLinks.jsx'
import { EMPTY_HINTS, syncHints } from './dialogHintsState.js'
import '../../../styles/dialog-hints.css'

const REVEAL_MS = 7000 // сказанное в репетиции само: английский в подсказке открывается сам после такой паузы (или по тапу)

// Один пузырёк. known — ответ уже говорили сами в «Репетиции заказа»: сначала виден только смысл (картинка и перевод), английский — «…» до тапа или паузы REVEAL_MS (тогда тап — не «тыканье», а просьба показать).
// Слова модуля — зелёные внутри фразы, ответ согласия — вся пилюля зелёная (dialogHintWords.js); обводка у всех жёлтая. Текст в двух слоях по словам для шифра (useCipherReveal.js)
const DEFAULT_WORDS = wordSet(MIKAFE_LESSON.moduleWords)
function HintText({ text, words }) {
  const parts = splitModuleWords(text, words), lens = parts.map(g => [...g.t].length)
  const segs = parts.map((g, k) => ({ ...g, l: lens[k], o: lens.slice(0, k).reduce((a, b) => a + b, 0) }))
  const layer = mask => segs.map((g, k) => (g.space ? g.t : <span key={k} data-w="" data-o={g.o} data-l={g.l} className={g.mod ? 'is-mod' : undefined}>{mask ? null : g.t}</span>))
  return <><span className="dlgCphReal">{layer(false)}</span><span className="dlgCphMask" aria-hidden="true">{layer(true)}</span></>
}
function OptCard({ c, i, onPoke, trOn, words }) {
  const icon = c.icon && !isPrice(c.icon) ? iconFor(c.icon) : null
  const [open, setOpen] = useState(!c.known)
  useEffect(() => { if (open) return undefined; const t = setTimeout(() => setOpen(true), REVEAL_MS); return () => clearTimeout(t) }, [open])
  return (
    <button type="button" className={`dlgOpt${c.stem ? ' dlgOpt--stem' : c.branch ? ' dlgOpt--branch' : ''}${isAgree(c) ? ' dlgOpt--agree' : ''}`} style={{ '--i': i }} tabIndex={-1} data-popup-pass="" data-hid={open ? undefined : ''} onClick={() => (open ? onPoke?.(c.icon ?? c.text) : setOpen(true))}>
      {isPrice(c.icon) ? <span className="dlgPrice">${c.icon}</span> : icon ? <span className="dlgIcon"><icon.C {...icon.props} /></span> : null}
      {(c.text || c.ru) && <span className="dlgOptText">{c.text && (open ? <b><HintText text={c.text} words={words} /></b> : <b className="dlgOptDots">• • •</b>)}{c.ru && <i>{c.ru}</i>}{c.tr && c.tr !== c.ru && <span className="dlgOptTr" aria-hidden={!trOn}><span><i>{c.tr}</i></span></span>}</span>}
    </button>
  )
}

// Подсказки хода — строки во всю ширину между краем панели микрофона и дальним краем столешницы (владелец 2026-12-10): выезжают из-за фона панели по одному, с паузой между строками; ушли — плавно «лопаются».
// Что в пузырьке: картинка и английская фраза (перевод — только вне режима частей). options — варианты ответа хода (dialogNudge.nudgeOptions: в режиме частей видны с начала хода, иначе после заминки);
// нет вариантов — одни картинки хода (turn.visual = { kind, items, labels?: false }; цена «38» — ценник). Это показ, не кнопки (отвечают голосом): тап «прожимает»
// пузырёк, а ответом не считается — onPoke зовёт Пита («не тыкай пальцем — скажи ей»). Компонент один на сцену: прошлые пузырьки держит, пока они лопаются. Только opacity/transform.
function DialogVisual({ visual = null, options = null, visible, onPoke = null, round = '', trOn: trAsk = false, moduleWords = null }) { // trAsk — перевод открыт кнопкой на панели (DialogTrButton)
  const opts = options?.length ? options : null
  const cards = opts ?? (visual?.items ?? []).slice(0, 3).map(id => ({ icon: id, text: visual.labels === false || isPrice(id) ? '' : labelOf(id), ru: '' }))
  const price = opts ? (visual?.items ?? []).find(isPrice) ?? null : null // ценник хода (счёт) показываем и при вариантах-фразах
  const id = cards.map(c => `${c.icon ?? ''}-${c.text}`).join('|')
  const [keep, setKeep] = useState(EMPTY_HINTS) // что показано сейчас (или лопается) и открыт ли перевод — сбрасывается при каждом новом появлении (dialogHintsState.js)
  const next = syncHints(keep, { visible, id, cards, price, round, tr: trAsk })
  if (next !== keep) setKeep(next)
  const hasTr = next.cards.some(c => c.tr && c.tr !== c.ru), trOn = hasTr && (next.vis ? trAsk : next.trOn)
  const words = moduleWords ? wordSet(moduleWords) : DEFAULT_WORDS // слова модуля: из пропса (dialog.lesson.moduleWords), иначе слова «Микафе»
  const { rootRef, armAll } = useCipherReveal()
  // НОВЫЙ ПОКАЗ = столбик стал видимым (visible false → true) или сменился набор подсказок (next.id; тогда столбик и пересоздаётся по key). Перевод, тап, раскрытие «• • •», смена round при том же столбике — не новый показ
  useLayoutEffect(() => { if (visible && next.cards.length) armAll() }, [visible, next.id]) // eslint-disable-line react-hooks/exhaustive-deps
  if (!next.cards.length) return null
  const tree = next.cards.some(c => c.stem) && next.cards.some(c => c.branch) // конструкция с продолжениями: начало слева, продолжения справа, между ними пунктир (DialogOptLinks)
  return (
    <div className={`dlgSide${tree ? ' dlgSide--tree' : ''}${trOn ? ' is-tr' : ''}${visible ? ' is-on' : ' is-out'}`} aria-hidden={!visible} data-count={next.cards.length} style={{ '--n': next.cards.length }} data-testid="dialog-options" key={next.id} ref={rootRef}>
      {tree && <DialogOptLinks id={next.id} />}
      {next.price && <span className="dlgSidePrice">${next.price}</span>}
      {next.cards.map((c, i) => <OptCard key={`${c.icon ?? ''}-${c.text}`} c={c} i={i} onPoke={onPoke} trOn={trOn} words={words} />)}
    </div>
  )
}

export default memo(DialogVisual)
