import { useState, lazy, Suspense } from 'react'
import { Gamepad2 } from 'lucide-react'
import { plural } from '../../../shared/lib/plural.js'
import { launchState } from './raceLaunchState.js'

// Вход в игру «Встряхнём память» из «Моей памяти» (PLAN_RACE_INTEGRATION_FABLE.md, этап 3): вторичная кнопка под главным действием, рядом со «Скажи вслух».
//  • слов хватает — кнопка «Встряхнём память» (название игры, решение владельца 2026-12-02); есть слова «пора повторить» — рядом их число, всё повторено — без числа («ещё игра»);
//  • годных слов меньше шести — вместо кнопки подсказка «нужно ещё N слов»; память пуста или данные не загрузились — ничего;
//  • админ видит кнопку всегда (режим теста в слое запуска обходит порог слов и не пишет память).
// Сам слой (движок игры, Vosk, звук) грузится отдельным куском только по тапу. В отпуске шапка кнопку не рисует вовсе.
const RaceOverlay = lazy(() => import('./RaceOverlay.jsx'))
const words = n => `${n} ${plural(n, 'слово', 'слова', 'слов')}`

export default function RaceLaunch({ race, isAdmin = false, onChanged = null }) { // race — useRaceReady шапки (LearnMainAction): по нему же шапка решает, показывать ли «Скажи вслух»
  const { deps, ready, reload } = race
  const [open, setOpen] = useState(false)
  const st = launchState(ready, isAdmin)
  if (st.kind === 'none') return null
  const close = played => { setOpen(false); if (played) { reload(); onChanged?.() } }
  return (
    <>
      {st.kind === 'need'
        ? <p className="rcNeed" data-testid="race-need">До игры «Встряхнём память» нужно ещё {words(st.need)}</p>
        : (
          <button type="button" className="sayLaunch sayLaunch--tab" onClick={() => setOpen(true)} data-testid="race-launch">
            <Gamepad2 size={16} aria-hidden="true" />
            <span>Встряхнём память</span>
            {st.kind === 'play' && <span className="rcLaunchCount">{words(st.count)}</span>}
          </button>
        )}
      {open && (
        <Suspense fallback={null}>
          <RaceOverlay deps={deps} isAdmin={isAdmin} onClose={close} />
        </Suspense>
      )}
    </>
  )
}
