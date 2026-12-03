import { useEffect, useState } from 'react'
import WordTranslateLine from '../../feed/WordTranslateLine.jsx'

// Перевод слова Мии по тапу — ТА ЖЕ плашка с линией, что у перевода слова в ленте (WordTranslateLine: плашка сверху по центру, кривая от слова; владелец 2026-12-03).
// tip — { x, y, blockTop, hostW, text } в координатах экрана сцены (считает DialogScreen по рамкам слов облачка) или null. Гаснет сама через 4 с, по тапу на плашку и при смене реплики.
const LIFE_MS = 4000
const OUT_MS = 140

export default function DialogWordTip({ tip, onClose }) {
  const [closing, setClosing] = useState(false)
  useEffect(() => {
    if (!tip) return undefined
    setClosing(false) // eslint-disable-line react-hooks/set-state-in-effect
    const t = setTimeout(() => setClosing(true), LIFE_MS), t2 = setTimeout(onClose, LIFE_MS + OUT_MS)
    return () => { clearTimeout(t); clearTimeout(t2) }
  }, [tip, onClose])
  if (!tip) return null
  return <div className="dlgTip" data-testid="dialog-word-tip"><WordTranslateLine pick={{ ...tip, closing }} onClose={onClose} /></div>
}
