import { useState, useEffect, useRef, lazy, Suspense } from 'react'
import { Gamepad2 } from 'lucide-react'
import { plural } from '../../../shared/lib/plural.js'
import { launchState } from './raceLaunchState.js'
import { useRaceResume } from './useRaceResume.js'
import { clearResume, onResumeChanged } from './raceResume.js'

// Вход в игру «Встряхни память» из «Моей памяти» — ВТОРАЯ СТРОКА под главной кнопкой «Повторить» (решение владельца 2026-12-28: карточки — главный инструмент, игра — вариант):
//  • слов хватает — «или сыграй: [Встряхни память]» (без своего числа); главной кнопки нет (всё повторено) — «можно сыграть: […]»;
//  • годных слов меньше шести — «игра откроется через N слов»; память пуста или данные не загрузились — ничего;
//  • игру бросили после 30 % — вместо строки игры «Продолжить игру» (до конца дня, raceResume.js) и мелкое «начать заново»;
//  • админ видит строку всегда (режим теста в слое запуска обходит порог слов и не пишет память) и число слов без озвучки.
// Сам слой (движок игры, Vosk, звук) грузится отдельным куском только по тапу. В отпуске шапка строку не рисует вовсе.
const RaceOverlay = lazy(() => import('./RaceOverlay.jsx'))
const words = n => `${n} ${plural(n, 'слово', 'слова', 'слов')}`

export default function RaceLaunch({ race, isAdmin = false, onChanged = null, main = true }) { // race — useRaceReady шапки (LearnMainAction); main — над строкой есть главная кнопка
  const { deps, ready, reload } = race
  const [open, setOpen] = useState(null) // null | 'new' | 'resume'
  const [plan, setPlan] = useState(null) // план продолжения, с которым открыт слой (точка снимается на старте — план нужен до закрытия)
  const st = launchState(ready, isAdmin)
  const resume = useRaceResume(true)
  // Игру бросили: слова записались позже закрытия слоя — данные игры перечитываются по сигналу. При открытом слое их не трогаем: смена плана посреди игры пересобрала бы её
  const openRef = useRef(false)
  useEffect(() => { openRef.current = !!open }, [open])
  useEffect(() => onResumeChanged(() => { if (!openRef.current) reload() }), [reload])
  const close = played => { setOpen(null); setPlan(null); if (played) { reload(); onChanged?.() } }
  const goOn = () => { setPlan(resume.plan); setOpen('resume') }
  const anew = () => { clearResume(); setOpen('new') }
  const layer = open && (
    <Suspense fallback={null}>
      <RaceOverlay deps={deps} isAdmin={isAdmin} resume={open === 'resume' ? plan : null} onClose={close} />
    </Suspense>
  )
  if (resume.plan) {
    return (
      <>
        <p className="rcAlt" data-testid="race-row">
          <button type="button" className="rcAltBtn rcAltBtn--go" onClick={goOn} data-testid="race-resume"><Gamepad2 size={14} aria-hidden="true" /><span>Продолжить игру</span></button>
          {st.kind === 'play' && <button type="button" className="rcAltLink" onClick={anew} data-testid="race-restart">начать заново</button>}
        </p>
        {layer}
      </>
    )
  }
  if (st.kind === 'none') return layer || null
  return (
    <>
      {st.kind === 'need'
        ? <p className="rcNeed" data-testid="race-need">Игра «Встряхни память» откроется через {words(st.need)}{st.unvoiced > 0 ? '. Часть слов ещё готовится к игре' : ''}</p>
        : (
          <p className="rcAlt" data-testid="race-row">
            <span className="rcAltLead">{main ? 'или сыграй:' : 'можно сыграть:'}</span>
            <button type="button" className="rcAltBtn" onClick={() => setOpen('new')} data-testid="race-launch"><Gamepad2 size={14} aria-hidden="true" /><span>Встряхни память</span></button>
          </p>
        )}
      {isAdmin && st.kind === 'play' && (st.short || st.unvoiced > 0) && (
        <p className="rcNeed rcNeed--admin" data-testid="race-admin-note">Админ: {[st.short ? `годных слов меньше шести (не хватает ${ready.need}) — только «Режим теста»` : null, st.unvoiced > 0 ? `без озвучки (в игру не идут): ${words(st.unvoiced)}` : null].filter(Boolean).join('; ')}</p>
      )}
      {layer}
    </>
  )
}
