import { useEffect, useMemo, useRef, useState } from 'react'
import DialogMia from './DialogMia.jsx'
import DialogListener from './DialogListener.jsx'
import PitSheet from './PitSheet.jsx'
import DialogVisual from './DialogVisual.jsx'
import DialogLights from './DialogLights.jsx'
import PitAvatar from '../../../shared/ui/PitAvatar.jsx'
import SendLogButton from '../../../shared/ui/SendLogButton.jsx'
import { sendLogs } from '../../../shared/lib/logUpload.js'
import { useDialogRun } from './useDialogRun.js'
import { helpHistory } from './dialogRun.js'
import { dlog, dlogReset, dialogJournal } from './dialogLog.js'
import { turnOf } from '../engine/dialogDirector.js'
import { withVoice } from '../dialogVoice.js'
import '../../../styles/dialog-screen.css'

// Экран финала-диалога: сцена с Мией на весь экран; сверху — «Закрыть», три огонька, (админу) кнопка «лог в GitHub» и аватар Пита (мини-чат подсказок);
// чат с Питом открывается окном сверху (история помощи); снизу панель микрофона ПОВЕРХ сцены (сцена не двигается). Пока говорит Мия или Пит — панель уезжает вниз (не перебивать), потом выезжает.
// «Закрыть» работает всегда: свой слой над всем (z-index выше попапов), попап микрофона её тап не глушит (data-popup-pass — раньше первый тап по ✕ только закрывал попап), Escape, лог нажатия (и что лежит поверх кнопки, если нажатие не прошло).
// dialog — JSON pit-dialog; onDone(summary, log) — диалог закончен; allowTyping/withLog — админский тест (поле текста, кнопка лога).
export default function DialogScreen({ dialog, seed = 0, allowTyping = false, withLog = false, onDone, onClose }) {
  const run = useDialogRun(dialog, { seed })
  const { phase, line, summary } = run
  const logged = useRef(0)
  const [sheet, setSheet] = useState(false) // окно чата с Питом: открывается на помощи (кнопкой или голосом) и по тапу на аватар, закрывается на ответе ученика
  const history = useMemo(() => helpHistory(run.log), [run.log])
  const helpCount = history.length
  useEffect(() => { if (helpCount > 0) setSheet(true) }, [helpCount]) // eslint-disable-line react-hooks/set-state-in-effect
  const answers = useMemo(() => run.log.filter(l => l.who === 'you' && l.kind !== 'help' && l.kind !== 'repeat' && !(l.kind === 'side' && l.intent === 'help')).length, [run.log]) // настоящие ответы (не просьбы о помощи)
  useEffect(() => { setSheet(false) }, [answers]) // eslint-disable-line react-hooks/set-state-in-effect
  const npcLine = useMemo(() => withVoice(run.npc, dialog.voice), [run.npc, dialog.voice]) // озвучка Мии из dialog.voice (по тексту реплики); нет озвучки — голос системы
  useEffect(() => { dlogReset({ id: dialog.id, seed, turns: dialog.turns.length, voiceLines: Object.keys(dialog.voice ?? {}).length }) }, [dialog, seed])
  useEffect(() => {
    for (const l of run.log.slice(logged.current)) dlog(l.who === 'you' ? 'you' : 'say', { who: l.who, kind: l.kind, text: l.text, ...(l.intent ? { intent: l.intent } : {}) })
    logged.current = run.log.length
  }, [run.log])
  useEffect(() => { dlog('phase', { phase, turn: run.turnId, lights: run.lights.used }) }, [phase, run.turnId, run.lights.used])
  useEffect(() => { if (summary) { dlog('done', summary); onDone?.(summary, run.log) } }, [summary]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!onClose) return undefined
    const onKey = e => { if (e.key === 'Escape') { dlog('ui', 'закрыто клавишей Escape'); onClose() } }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  const listening = phase === 'listening'
  const coach = phase === 'speaking' && line?.who === 'coach' ? line : null
  const turn = turnOf(dialog, run.turnId)
  const closeDown = e => {
    const r = e.currentTarget.getBoundingClientRect()
    const top = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)
    dlog('ui', `нажато «Закрыть»; поверх кнопки: ${top === e.currentTarget ? 'сама кнопка' : `${top?.tagName?.toLowerCase()}.${String(top?.className ?? '').slice(0, 40)}`}`)
  }
  const send = (comment, opts) => sendLogs({ comment, ...opts, journal: dialogJournal() })
  return (
    <div className="dlg" data-phase={phase}>
      <div className="dlgScene">
        {npcLine && <DialogMia key={run.npcKey} line={npcLine} at={run.npcAt} onEnded={run.lineDone} />}
      </div>
      <div className="dlgTop">
        {onClose && <button type="button" className="dlgClose" data-popup-pass="" onPointerDown={closeDown} onClick={onClose} aria-label="Закрыть">✕</button>}
        <DialogLights lights={run.lights} />
        {withLog && <SendLogButton className="dlgLogBtn" label="📤 лог" send={send} onOpen={() => dlog('ui', 'открыт попап отправки лога')} data-testid="dialog-send-log" />}
      </div>
      {turn?.visual && <DialogVisual key={turn.id} visual={turn.visual} visible={listening} />}
      <PitSheet open={sheet} onToggle={() => { dlog('ui', `чат с Питом: ${sheet ? 'свернут' : 'открыт'}`); setSheet(o => !o) }} history={history} canAsk={listening} onHelp={run.help}
        speaking={coach} voice={dialog.voice} at={run.idx} onEnded={run.lineDone} />
      <div className={`dlgPanel${listening ? ' is-up' : ''}`} aria-hidden={!listening} inert={!listening || undefined}>
        {turn && <DialogListener key={run.attempt} turn={turn} listening={listening} onHeard={run.heard} allowTyping={allowTyping} />}
        <div className="dlgActions">
          <button type="button" className="dlgBtn" onClick={run.repeat} disabled={!listening}>Ещё раз</button>
          <button type="button" className="dlgBtn dlgBtn--pit" onClick={run.help} disabled={!listening}>
            <span className="dlgBtnAva"><PitAvatar size={22} /></span>Пит, помоги
          </button>
        </div>
      </div>
    </div>
  )
}
