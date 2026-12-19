import { useLayoutEffect, useRef, useState } from 'react'
import { usePanelRiseDrop } from '../../player/panels/usePanelRiseDrop.js'

// Панель выбора в чате финала («Порепетировать» / «Сразу в кафе») — панель «выбери слово» урока С ЕЁ ЖЕ МЕХАНИКОЙ (player/panels/choose-word/ChooseWordPanel.jsx), а не её подобие
// (владелец 2026-12-19: «вижу ломаную анимацию появления модуля»). Раньше: класс видимости давал панели CSS-переход 380 мс, история в те же кадры ехала своей анимацией 280 мс другой кривой
// (уходила вверх раньше панели), распорка стояла ВНУТРИ ленты без поправки на слот «печатает» и safe-area (зазор над панелью 53 px вместо 12), при выборе панель снималась из DOM без ухода.
// Теперь: распорка — сосед ленты, как у урока (.chooseWordSpacer: высота меняется разом, поправки — feed.css), подъём и спуск — общий хук панелей урока (usePanelRiseDrop → panelRise.js):
// панель и история едут одной парой анимаций, история трогается в момент касания; на спуске ответ ученика уже стоит в ленте невидимым и въезжает, когда история встала (onReveal).
// Монтируется с первым выбором (хук меряет закрытую распорку при монтировании). choice — { options: [{ id, text }] } или null (после выбора панель доигрывает уход с прежними вариантами); open — пора показать; onPick(id) — СИНХРОННО в касании (звук репетиции и кафе ждёт жест).
export default function DialogChoice({ choice, open, onPick, onReveal }) {
  const [kept, setKept] = useState(choice)
  if (choice && choice !== kept) setKept(choice)
  const [picked, setPicked] = useState(null)
  const [wasOpen, setWasOpen] = useState(open)
  if (open !== wasOpen) { setWasOpen(open); if (open) setPicked(null) }
  const options = kept?.options ?? []
  const panelRef = useRef(null)
  const [panelH, setPanelH] = useState(0)
  useLayoutEffect(() => { setPanelH(panelRef.current?.offsetHeight ?? 0) }, [options.length])
  const show = open && panelH > 0
  const rise = usePanelRiseDrop({ show, panelRef, spacerSel: '.dlgChoiceSpacer', panelH, label: 'dlg-choice' })
  const tap = id => {
    if (!show || picked != null) return
    setPicked(id)
    rise.prepareClose({ reveal: { onReveal, done() {} } }) // до закрытия, тем же тиком, что и вставка ответа в ленту — как у панели урока
    onPick(id)
  }
  return (
    <>
      <div className="chooseWordSpacer dlgChoiceSpacer" style={{ height: show ? panelH : 0, transition: 'none' }} />
      <div ref={panelRef} className={`chooseWordPanel dlgChoice${show ? ' chooseWordPanelVisible' : ''}`} data-testid="dialog-choice">
        <div className="chooseWordInner">
          {options.map(o => (
            <button type="button" key={o.id} className={`chooseWordBtn${picked == null ? '' : picked === o.id ? ' chooseWordBtnFlashOk' : ' chooseWordBtnDimmed'}`}
              disabled={!show || picked != null} onClick={() => tap(o.id)} data-testid={`dialog-choice-${o.id}`}>{o.text}</button>
          ))}
        </div>
      </div>
    </>
  )
}
