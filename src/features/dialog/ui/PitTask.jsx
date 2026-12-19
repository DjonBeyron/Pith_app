import { memo, useEffect, useRef, useState } from 'react'
import { Check } from 'lucide-react'
import pitHead from '../../../shared/assets/pitHead.webp'

// Пит «на связи» в сцене финала (владелец 2026-12-11): аватар в правом верхнем углу (голова в кружке, уши и зелёная точка «онлайн» выходят за кружок) и его ПРОСЬБА —
// свой интерес Пита в сцене (dialog.scene.brief). В начале сцены просьба пару секунд видна плашкой под аватаром (up), потом сжимается в него; тап по аватару показывает
// её снова (open), тап мимо — прячет. steps — просьба по шагам [{ ru, done }] (engine/dialogBrief.js): мини-список дел с зелёными галочками; шаг закрыт — под аватаром
// на пару секунд всплывает окно «✓ шаг» (Пит видит, что ученик идёт верно; владелец 2026-12-19). Подсказок, чата и «Пит, помоги» здесь больше нет: помощь ученику — варианты ответа после заминки и перевод слова по тапу.
const FLASH_MS = 2600

function PitTask({ task = null, steps = null, up = false, open = false, onToggle }) {
  const toggleRef = useRef(onToggle)
  useEffect(() => { toggleRef.current = onToggle })
  useEffect(() => {
    if (!open) return undefined
    const onDown = e => { if (!e.target.closest?.('.dlgPit')) toggleRef.current?.() } // тап вне плашки прячет её, сам тап не глушим
    document.addEventListener('pointerdown', onDown, true)
    return () => document.removeEventListener('pointerdown', onDown, true)
  }, [open])
  const doneKey = steps?.map(s => (s.done ? 1 : 0)).join('') ?? ''
  const wasKey = useRef(doneKey)
  const [flash, setFlash] = useState(null) // только что закрытый шаг: { i, text }
  useEffect(() => {
    const was = wasKey.current
    wasKey.current = doneKey
    const i = [...doneKey].findIndex((c, k) => c === '1' && was[k] !== '1')
    if (i < 0) return undefined
    setFlash({ i, text: String(steps[i].ru).split(':')[0] })
    const t = setTimeout(() => setFlash(null), FLASH_MS)
    return () => clearTimeout(t)
  }, [doneKey]) // eslint-disable-line react-hooks/exhaustive-deps
  const shown = !!task && (up || open)
  return (
    <div className="dlgPit">
      <button type="button" className="dlgPitBtn" onClick={task ? onToggle : undefined} aria-label="Просьба Пита" aria-expanded={shown} data-popup-pass="" data-testid="dialog-pit">
        <span className="dlgPitRing" aria-hidden="true" />
        <span className="dlgPitHead" aria-hidden="true"><img src={pitHead} alt="" draggable={false} decoding="async" /></span>
        <span className="dlgPitDot" aria-hidden="true" />
      </button>
      {task && (
        <div className={`dlgPitTask${shown ? ' is-up' : ''}`} role="status" aria-hidden={!shown} data-testid="dialog-pit-task">
          <b>Пит просит</b>
          {steps?.length ? <ul className="dlgPitSteps">{steps.map((s, i) => <li key={i} data-done={s.done ? '' : undefined}><i aria-hidden="true">{s.done && <Check size={11} strokeWidth={3.6} />}</i><span>{s.ru}</span></li>)}</ul> : task}
        </div>
      )}
      {flash && !shown && <p className="dlgPitDone" key={flash.i} role="status" data-testid="dialog-pit-done"><i aria-hidden="true"><Check size={12} strokeWidth={3.6} /></i>{flash.text}</p>}
    </div>
  )
}

export default memo(PitTask)
