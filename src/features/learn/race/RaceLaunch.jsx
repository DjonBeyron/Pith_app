import { useState, lazy, Suspense } from 'react'
import { Gamepad2 } from 'lucide-react'
import { plural } from '../../../shared/lib/plural.js'
import { useRaceReady } from './useRaceReady.js'
import { launchState } from './raceLaunchState.js'

// Вход в игру «Встряхни память» из «Моей памяти» (PLAN_RACE_INTEGRATION_FABLE.md, этап 3): вторичная кнопка под главным действием, рядом со «Скажи вслух».
//  • слов хватает и есть слова «пора повторить» — «Сыграть» со счётчиком; все слова на сегодня повторены — «Ещё игра»;
//  • годных слов меньше шести — вместо кнопки подсказка «нужно ещё N слов»; память пуста или данные не загрузились — ничего;
//  • админ видит кнопку всегда (режим теста в слое запуска обходит порог слов и не пишет память).
// Сам слой (движок игры, Vosk, звук) грузится отдельным куском только по тапу. В отпуске шапка кнопку не рисует вовсе.
const RaceOverlay = lazy(() => import('./RaceOverlay.jsx'))
const words = n => `${n} ${plural(n, 'слово', 'слова', 'слов')}`

export default function RaceLaunch({ isAdmin = false, onChanged = null }) {
  const { deps, ready, reload } = useRaceReady(true)
  const [open, setOpen] = useState(false)
  const st = launchState(ready, isAdmin)
  if (st.kind === 'none') return null
  const close = played => { setOpen(false); if (played) { reload(); onChanged?.() } }
  return (
    <>
      {st.kind === 'need'
        ? <p className="rcNeed" data-testid="race-need">До игры «Встряхни память» нужно ещё {words(st.need)}</p>
        : (
          <button type="button" className="sayLaunch sayLaunch--tab" onClick={() => setOpen(true)} data-testid="race-launch">
            <Gamepad2 size={16} aria-hidden="true" />
            <span>{st.kind === 'play' ? 'Сыграть' : 'Ещё игра'}</span>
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
