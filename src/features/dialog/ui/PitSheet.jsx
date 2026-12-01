import { memo, useEffect, useRef } from 'react'
import PitAvatar from '../../../shared/ui/PitAvatar.jsx'
import { withVoice } from '../dialogVoice.js'
import { playPitUrl, stopPitAudio } from './pitAudio.js'

// Чат с Питом «на созвоне» (владелец 2026-12-01): аватар Пита ВСЕГДА в правом верхнем углу; тап по нему (или «Пит, помоги») открывает окно чата в стиле чата приложения —
// вся история помощи за диалог: реплики Пита слева (подколка, подсказка), просьбы ученика справа; внутри — своя кнопка «Пит, помоги» (то же можно сказать вслух: Pit, help).
// Новая реплика Пита звучит (если озвучена, pitAudio.js) и держит очередь «говорят» на время озвучки (иначе — на время чтения): onEnded(at) один раз.
// history — helpHistory(log), speaking — реплика очереди или null, open/onToggle — состояние окна у экрана (он сам открывает его на новой помощи и закрывает на ответе).
const holdMs = line => (line?.duration ? Math.round(line.duration * 1000) + 250 : 900 + String(line?.text ?? '').length * 45)

function PitSheet({ open, onToggle, history = [], canAsk = false, onHelp, speaking = null, voice = null, at = 0, onEnded }) {
  const endRef = useRef(onEnded)
  const bodyRef = useRef(null)
  const heard = useRef(0)
  useEffect(() => { endRef.current = onEnded })
  useEffect(() => {
    if (!speaking) return undefined
    const t = setTimeout(() => endRef.current?.(at), holdMs(withVoice(speaking, voice)))
    return () => clearTimeout(t)
  }, [speaking, at, voice])
  const pitCount = history.filter(m => m.side === 'pit').length
  useEffect(() => {
    if (pitCount <= heard.current) { heard.current = pitCount; return }
    heard.current = pitCount
    const last = [...history].reverse().find(m => m.side === 'pit')
    const url = withVoice(last, voice)?.audio
    if (url) playPitUrl(url)
  }, [pitCount, history, voice])
  useEffect(() => () => stopPitAudio(), [])
  useEffect(() => { if (open && bodyRef.current) bodyRef.current.scrollTop = bodyRef.current.scrollHeight }, [open, history.length])
  return (
    <>
      <div className="dlgPit">
        <button type="button" className="dlgPitBtn" onClick={onToggle} aria-label="Пит" aria-expanded={open} data-popup-pass="">
          <PitAvatar size={44} />
          {!open && pitCount > 0 && <span className="dlgPitDot" aria-hidden="true" />}
        </button>
      </div>
      {open && (
        <div className="dlgSheet" role="dialog" aria-label="Чат с Питом" data-testid="dialog-pit-sheet">
          <div className="dlgSheetHead">
            <span className="dlgSheetAva"><PitAvatar size={32} /></span>
            <span className="dlgSheetName">Пит<small>на связи</small></span>
            <button type="button" className="dlgSheetX" onClick={onToggle} aria-label="Свернуть чат">✕</button>
          </div>
          <div className="dlgSheetBody" ref={bodyRef} role="log" aria-live="polite">
            {history.length === 0 && <p className="dlgSheetEmpty">Застрял — нажми «Пит, помоги» или скажи вслух: Pit, help</p>}
            {history.map((m, i) => <p key={`${i}-${m.text}`} className={`dlgMsg dlgMsg--${m.side}`} data-kind={m.kind}>{m.text}</p>)}
          </div>
          <div className="dlgSheetFoot">
            <button type="button" className="dlgBtn dlgBtn--pit" disabled={!canAsk} onClick={onHelp} data-testid="dialog-sheet-help">
              <span className="dlgBtnAva"><PitAvatar size={22} /></span>Пит, помоги
            </button>
          </div>
        </div>
      )}
    </>
  )
}

export default memo(PitSheet)
