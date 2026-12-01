import { memo, useEffect, useRef, useState } from 'react'
import PitAvatar from '../../../shared/ui/PitAvatar.jsx'

// «Мини-чат» Пита (владелец: «иконка Пита всегда сверху в правом углу, подсказки — как мини-чат»). Аватар Пита всегда в правом верхнем углу;
// под ним — сообщения Пита за ТЕКУЩИЙ ход (подколка + подсказка), они остаются на экране, пока ученик не ответит (подсказку надо видеть, пока говоришь).
// Тап по аватару сворачивает/разворачивает сообщения. Пока идёт очередь реплик Пита (speaking — coach), панель микрофона закрыта; реплика
// «дозвучала» через время чтения: onEnded(at) один раз. lines — сообщения за ход ({ text, kind: 'tease' | 'hint' | 'model' | 'choices' }), speaking — реплика очереди или null.
const HOLD_MS = line => 1400 + String(line?.text ?? '').length * 55
const MAX_SHOWN = 3

function PitChat({ lines = [], speaking = null, at = 0, onEnded }) {
  const [folded, setFolded] = useState(false)
  const endRef = useRef(onEnded)
  useEffect(() => { endRef.current = onEnded })
  useEffect(() => {
    if (!speaking) return undefined
    const t = setTimeout(() => endRef.current?.(at), HOLD_MS(speaking))
    return () => clearTimeout(t)
  }, [speaking, at])
  const shown = folded ? [] : lines.slice(-MAX_SHOWN)
  return (
    <div className="dlgPitChat">
      <button type="button" className="dlgPitBtn" onClick={() => setFolded(f => !f)} aria-label="Пит" aria-expanded={!folded}>
        <PitAvatar size={44} />
        {folded && lines.length > 0 && <span className="dlgPitDot" aria-hidden="true" />}
      </button>
      {shown.length > 0 && (
        <div className="dlgPitMsgs" role="log" aria-live="polite">
          {shown.map((l, i) => <p key={`${i}-${l.text}`} className="dlgPitMsg" data-kind={l.kind}>{l.text}</p>)}
        </div>
      )}
    </div>
  )
}

export default memo(PitChat)
