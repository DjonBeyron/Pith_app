import { useEffect, useState } from 'react'
import { loadHints, nextHint, HINT_MS } from './raceLoadHints.js'
import '../../../styles/player/modules/race-load-hints.css'

// Подсказки внизу слоя запуска игры (до тапа «Начать»): одна фраза, смена раз в HINT_MS по кругу. Рисуется только пока игра не
// начата (on) — после старта компонента нет в дереве, таймер снят, ничего не тикает. Смена — обычный setInterval (не кадры);
// появление фразы — короткое проявление по opacity (на слабом устройстве и при «меньше движения» — без него, см. стиль).
export default function RaceLoadHints({ plan = null, on = true }) {
  const [hints] = useState(() => loadHints(plan))
  const [i, setI] = useState(0)
  useEffect(() => {
    if (!on || hints.length < 2) return undefined
    const t = setInterval(() => setI(x => nextHint(x, hints.length)), HINT_MS)
    return () => clearInterval(t)
  }, [on, hints])
  if (!on || !hints.length) return null
  return <p className="rcHint" key={i} aria-live="polite" data-testid="race-load-hint">{hints[i]}</p>
}
