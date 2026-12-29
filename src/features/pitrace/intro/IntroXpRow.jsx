import { useEffect, useState } from 'react'
import { grantedXp, onIntroXp } from '../../../shared/lib/intro/introXp.js'

// Строка «XP» на экране итога игры-знакомства (RaceSummary.jsx, только plan.intro). Показывается, только когда XP за игру
// действительно начислен (сервер ответил — shared/lib/intro/introXp.js): гостю, без сети и до ответа сервера строки нет — не обещаем.
export default function IntroXpRow() {
  const [xp, setXp] = useState(() => grantedXp())
  useEffect(() => onIntroXp(setXp), [])
  if (!(xp > 0)) return null
  return <div><dt>XP</dt><dd data-testid="race-summary-xp">+{xp}</dd></div>
}
