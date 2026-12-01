import { memo, useEffect, useRef } from 'react'

// Пит «на созвоне»: круглая плашка в углу сцены с его репликой-подсказкой (подколка + начало фразы / каркас / образец). Пока кружок — текст
// (озвучка Пита и анимация — отдельным шагом). Реплика висит время чтения и сама сообщает, что дозвучала: onEnded(at) один раз.
// line — { text, kind: 'tease' | 'hint' | 'model', level? }; kind 'hint' / 'model' показывается крупно (это то, что надо сказать).
const HOLD_MS = line => 1400 + String(line?.text ?? '').length * 55

function PitCall({ line, at, onEnded }) {
  const endRef = useRef(onEnded)
  useEffect(() => { endRef.current = onEnded })
  useEffect(() => {
    if (!line) return undefined
    const t = setTimeout(() => endRef.current?.(at), HOLD_MS(line))
    return () => clearTimeout(t)
  }, [line, at])
  if (!line) return null
  return (
    <div className="dlgPit" data-kind={line.kind} role="status" aria-live="polite">
      <span className="dlgPitAva" aria-hidden="true">П</span>
      <span className="dlgPitText">{line.text}</span>
    </div>
  )
}

export default memo(PitCall)
