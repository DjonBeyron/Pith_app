import { memo, useEffect, useRef } from 'react'
import PitAvatar from '../../../shared/ui/PitAvatar.jsx'
import pitHead from '../../../shared/assets/pitHead.webp'
import { useHudPopupExit } from '../../../app/hudPopupState.js'
import { withVoice } from '../dialogVoice.js'
import { PIT_GREETING } from '../dialogDefaults.js'
import { playPitUrl, stopPitAudio } from './pitAudio.js'

// Чат с Питом «на созвоне» (владелец 2026-12-01): аватар Пита ВСЕГДА в правом верхнем углу (голова в кружке, уши и зелёная точка «онлайн» выходят за кружок — pitHead.webp); у аватара в начале сцены «висит» сообщение Пита «Нужна помощь? Просто напиши мне!» (greeting),
// оно же первое в истории. Тап по аватару открывает окно — КОПИЮ чата приложения: шапка `.playerTopBar`, лента `.playerFeed` (новое внизу), пузыри Пита `.playerMsgBubble--text` слева и просьбы
// ученика («Пит, помоги») `.playerMsgBubble--response` справа; внутри своя кнопка «Пит, помоги» (то же можно сказать вслух: Pit, help). Открытие/закрытие — стандарт приложения для окон худа
// (как окно энергии): «пружинка» popSpringIn, закрытие hudPopOut (см. PROJECT.md → «Стандарт анимаций окон»). Новая реплика Пита звучит (если озвучена) и держит очередь «говорят» на
// время озвучки (тап вне окна и вне аватара закрывает окно): onEnded(at) один раз. history — helpHistory(log), speaking — реплика очереди или null, srcOf — прогретая озвучка (useVoiceWarm).
const holdMs = line => (line?.duration ? Math.round(line.duration * 1000) + 250 : 900 + String(line?.text ?? '').length * 45)

function PitSheet({ open, onToggle, history = [], canAsk = false, onHelp, speaking = null, voice = null, srcOf = null, at = 0, onEnded, greeting = false, hello = PIT_GREETING, task = null }) {
  const endRef = useRef(onEnded)
  const heard = useRef(0)
  const pop = useHudPopupExit(open)
  const toggleRef = useRef(onToggle)
  useEffect(() => { endRef.current = onEnded; toggleRef.current = onToggle })
  useEffect(() => {
    if (!open) return undefined
    const onDown = e => { if (!e.target.closest?.('.dlgSheet, .dlgPit')) toggleRef.current?.() } // тап вне окна закрывает его, сам тап не глушим
    document.addEventListener('pointerdown', onDown, true)
    return () => document.removeEventListener('pointerdown', onDown, true)
  }, [open])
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
    if (url && !last.silent) playPitUrl(url, srcOf) // подсказка, заданная текстом, не звучит
  }, [pitCount, history, voice, srcOf])
  useEffect(() => () => stopPitAudio(), [])
  const full = [{ side: 'pit', text: hello, kind: 'hello' }, ...history]
  return (
    <>
      <div className="dlgPit">
        <button type="button" className="dlgPitBtn" onClick={onToggle} aria-label="Пит" aria-expanded={open} data-popup-pass="">
          <span className="dlgPitRing" aria-hidden="true" />
          <span className="dlgPitHead" aria-hidden="true"><img src={pitHead} alt="" draggable={false} decoding="async" /></span>
          <span className="dlgPitDot" aria-hidden="true" />
        </button>
        {task
          ? <p className={`dlgPitTask${greeting && !open ? ' is-up' : ''}`} role="status" aria-hidden={!(greeting && !open)}><b>Пит просит</b>{task}</p> /* просьба Пита: в начале сцены сверху, потом «уезжает» в аватар (владелец 2026-12-11) */
          : greeting && !open && <p className="dlgPitHello" role="status">{hello}</p>}
      </div>
      {pop.shown && (
        <div className={`dlgSheet${pop.closing ? ' dlgSheet--out' : ''}`} role="dialog" aria-label="Чат с Питом" data-testid="dialog-pit-sheet">
          <div className="playerTopBar dlgSheetBar">
            <div className="playerTopBarAvatar"><PitAvatar size={36} /></div>
            <div className="playerTopBarInfo">
              <span className="playerTopBarName">Пит</span>
              <span className="playerTopBarStatus">онлайн</span>
            </div>
            <button type="button" className="dlgSheetX" onClick={onToggle} aria-label="Свернуть чат">✕</button>
          </div>
          {task && <p className="dlgSheetTask"><b>Пит просит</b>{task}</p>}
          <div className="playerFeed dlgSheetFeed" role="log" aria-live="polite">
            <div className="playerFeedInner">
              {full.map((m, i) => (
                m.side === 'me'
                  ? <div key={`${i}-${m.text}`} className="playerMsgRow playerMsgRowRight dlgRow"><div className="playerMsgBubble playerMsgBubble--response"><p className="playerText">{m.text}</p></div></div>
                  : <div key={`${i}-${m.text}`} className="playerMsgRow dlgRow"><div className="playerMsgBubble playerMsgBubble--text"><p className={`playerText${m.kind === 'hint' || m.kind === 'model' ? ' dlgText--hint' : ''}`}>{m.text}</p></div></div>
              ))}
            </div>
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
