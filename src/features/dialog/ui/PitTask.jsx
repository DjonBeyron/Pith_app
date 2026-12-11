import { memo, useEffect, useRef } from 'react'
import pitHead from '../../../shared/assets/pitHead.webp'

// Пит «на связи» в сцене финала (владелец 2026-12-11): аватар в правом верхнем углу (голова в кружке, уши и зелёная точка «онлайн» выходят за кружок) и его ПРОСЬБА —
// свой интерес Пита в сцене (dialog.scene.brief). В начале сцены просьба пару секунд видна плашкой под аватаром (up), потом сжимается в него; тап по аватару показывает
// её снова (open), тап мимо — прячет. Подсказок, чата и «Пит, помоги» здесь больше нет: помощь ученику — варианты ответа после заминки и перевод слова по тапу.
function PitTask({ task = null, up = false, open = false, onToggle }) {
  const toggleRef = useRef(onToggle)
  useEffect(() => { toggleRef.current = onToggle })
  useEffect(() => {
    if (!open) return undefined
    const onDown = e => { if (!e.target.closest?.('.dlgPit')) toggleRef.current?.() } // тап вне плашки прячет её, сам тап не глушим
    document.addEventListener('pointerdown', onDown, true)
    return () => document.removeEventListener('pointerdown', onDown, true)
  }, [open])
  const shown = !!task && (up || open)
  return (
    <div className="dlgPit">
      <button type="button" className="dlgPitBtn" onClick={task ? onToggle : undefined} aria-label="Просьба Пита" aria-expanded={shown} data-popup-pass="" data-testid="dialog-pit">
        <span className="dlgPitRing" aria-hidden="true" />
        <span className="dlgPitHead" aria-hidden="true"><img src={pitHead} alt="" draggable={false} decoding="async" /></span>
        <span className="dlgPitDot" aria-hidden="true" />
      </button>
      {task && <p className={`dlgPitTask${shown ? ' is-up' : ''}`} role="status" aria-hidden={!shown}><b>Пит просит</b>{task}</p>}
    </div>
  )
}

export default memo(PitTask)
