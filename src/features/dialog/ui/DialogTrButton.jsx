import { memo, useEffect, useState } from 'react'
import { Languages } from 'lucide-react'

const PULSE_MS = 1600 // сколько подсказки с переводом висят без ответа, прежде чем кнопка начнёт пульсировать

// Кнопка перевода сцены — справа на панели микрофона (владелец 2026-12-21: поменялась местами с клавиатурой; 2026-12-20 была слева): нажимается всегда, открывает перевод реплики Мии и подсказок хода.
// armed — подсказки с переводом показаны, а перевод закрыт: через PULSE_MS кнопка заметно пульсирует масштабом (dlgBtn--tr.is-pulse, dialog-hints.css), пока не нажмут или не сменится ход.
function DialogTrButton({ on, armed, onClick }) {
  const [late, setLate] = useState(false)
  useEffect(() => { if (!armed) return undefined; const t = setTimeout(() => setLate(true), PULSE_MS); return () => { clearTimeout(t); setLate(false) } }, [armed])
  return (
    <button type="button" className={`dlgBtn dlgBtn--type dlgBtn--tr${armed && late ? ' is-pulse' : ''}`} data-popup-pass="" onClick={onClick} aria-pressed={on} aria-label="Перевод" title="Перевод" data-testid="dialog-tr-btn">
      <Languages size={20} aria-hidden="true" />
    </button>
  )
}

export default memo(DialogTrButton)
