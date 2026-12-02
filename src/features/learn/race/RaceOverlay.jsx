import { useState, useMemo, useRef, useCallback } from 'react'
import { createPortal } from 'react-dom'
import { X } from 'lucide-react'
import RotatePhoneModule from '../../player/modules/rotate-phone/RotatePhoneModule.jsx'
import { buildGamePlan } from '../../pitrace/plan/racePlanGame.js'
import { sprintWords } from '../../pitrace/raceWords.js'
import { plural } from '../../../shared/lib/plural.js'
import '../../../styles/learn-race.css'

// Слой запуска игры «Встряхни память» из «Моей памяти» (portal в body; грузится отдельным куском по тапу кнопки RaceLaunch). Собирает прод-план из памяти (plan/racePlanGame.buildGamePlan) и держит
// модуль игры (RotatePhoneModule bare): он проверяет слух Vosk, греет звук и по тапу «Начать» (жест) открывает сцену на весь экран с попапом «Голосом / Пальцами». Игра закончилась — слой закрывается,
// вкладка перечитывает память. Админу: галочка «Режим теста» (порог слов не мешает, память не пишется) и отладочный HUD игры.
const WHY = { no_phrase: 'Нет ни одной начатой фразы — начни любой модуль, и игра соберётся из его слов', few: 'Слов для игры пока мало', empty: 'Память пока пуста', offline: 'Не получилось загрузить слова — проверь сеть' }
const words = n => `${n} ${plural(n, 'слово', 'слова', 'слов')}`

export default function RaceOverlay({ deps, isAdmin = false, onClose }) {
  const [test, setTest] = useState(false)
  const [run] = useState(() => Date.now()) // семя игры: каждая открытая игра — свой порядок слов
  const built = useMemo(() => buildGamePlan(deps, { test: isAdmin && test, run }), [deps, isAdmin, test, run])
  const node = useMemo(() => (built.plan ? { id: 'race-learn', type: 'rotate_phone', isHistory: false, typeData: { rotate_phone: { plan: built.plan } } } : null), [built.plan])
  const [status, setStatus] = useState({ phase: 'wait', busy: false, ready: false, problem: '' })
  const startRef = useRef(null)
  const playedRef = useRef(false)
  const idle = status.phase === 'wait' && !status.busy && status.ready
  const count = built.plan ? sprintWords(built.plan).length : 0
  const start = () => { playedRef.current = true; startRef.current?.() }
  const done = useCallback(() => onClose(true), [onClose])

  return createPortal(
    <div className="rcSheet" data-testid="race-sheet">
      <div className="sayCenter">
        <p className="sayTitle">Встряхнём память</p>
        {built.plan
          ? <p className="saySub">В игре {words(count)}{built.due > 0 ? `, из них пора повторить: ${Math.min(built.due, count)}` : ''}. Около пяти минут</p>
          : <p className="saySub" data-testid="race-sheet-why">{WHY[built.reason] ?? 'Игра пока не собирается'}</p>}
        {built.plan && <button type="button" className="sayBtn" onClick={start} disabled={!idle} data-testid="race-begin">{idle ? 'Начать' : status.phase === 'wait' ? 'Готовлю игру…' : 'Игра идёт'}</button>}
        {isAdmin && (
          <label className="rcTest">
            <input type="checkbox" checked={test} disabled={status.phase !== 'wait'} onChange={e => setTest(e.target.checked)} data-testid="race-test-mode" />
            <span>Режим теста (админ): порог слов не мешает, память и XP не пишутся</span>
          </label>
        )}
        {node && <RotatePhoneModule node={node} bare forceDebug={isAdmin} startRef={startRef} onStatus={setStatus} onDone={done} />}
      </div>
      <button type="button" className="rcClose" onClick={() => onClose(playedRef.current)} aria-label="Закрыть" data-testid="race-sheet-close"><X size={20} /></button>
    </div>,
    document.body,
  )
}
