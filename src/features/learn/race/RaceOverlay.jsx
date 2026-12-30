import { useState, useMemo, useRef, useCallback, useEffect } from 'react'
import { createPortal } from 'react-dom'
import { X } from 'lucide-react'
import RotatePhoneModule from '../../player/modules/rotate-phone/RotatePhoneModule.jsx'
import { buildGamePlan } from '../../pitrace/plan/racePlanGame.js'
import { sprintWords, extrasOf } from '../../pitrace/raceWords.js'
import { buildRaceActs } from '../../pitrace/raceRecipe.js'
import { STAGES_ROUND, RACE_TITLES } from '../../pitrace/raceOnly.js'
import { summarizePlan, planLogLine } from '../../pitrace/plan/racePlanSummary.js'
import { loadRehearsalForm, parsePlanJson } from '../../rehearsal/rehearsalTestForm.js'
import { normalizePlan } from '../../rehearsal/rehearsalPlan.js'
import { pLog } from '../../../shared/lib/debug.js'
import { plural } from '../../../shared/lib/plural.js'
import { clearResume } from './raceResume.js'
import RaceLoadHints from '../../pitrace/load/RaceLoadHints.jsx'
import '../../../styles/learn-race.css'

// Слой запуска игры «Встряхни память» из «Моей памяти» (portal в body; грузится отдельным куском по тапу кнопки RaceLaunch). Собирает прод-план из памяти (plan/racePlanGame.buildGamePlan) и держит
// модуль игры (RotatePhoneModule bare): он проверяет слух Vosk, греет звук и по тапу «Начать» (жест) открывает сцену на весь экран с попапом «Голосом / Пальцами». Игра закончилась — слой закрывается,
// вкладка перечитывает память. Админу: галочка «Режим теста» (порог слов не мешает, память не пишется), отладочный HUD игры и «Игра со стенда» — та же полная игра, что запускала кнопка стенда в админке
// (фикстура плана из «Голос» → настройки, все этапы с Питом и Мией; память не пишется). Под кнопкой — состав игры: какие этапы соберутся из памяти и почему каких-то нет (та же строка — в журнале «[plan] …»).
// resume — план «Продолжить игру» (raceResume.resumePlan): слой запускает его как есть, без галочек админа; точка возврата снимается по тапу «Начать» (бросит снова после 30 % — движок пришлёт новую).
const WHY = { no_phrase: 'Нет ни одной начатой фразы — начни любой модуль, и игра соберётся из его слов', few: 'Слов для игры пока мало', empty: 'Память пока пуста', offline: 'Не получилось загрузить слова — проверь сеть' }
const words = n => `${n} ${plural(n, 'слово', 'слова', 'слов')}`

/** План стенда админки: фикстура из настроек «Голос» в режиме главной кнопки стенда (как RaceBlock) */
function standPlan() {
  const { plan } = parsePlanJson(loadRehearsalForm().json)
  return plan ? { ok: true, reason: null, due: 0, plan: normalizePlan({ ...plan, source: 'sim', game: 'race', round: STAGES_ROUND, extraWords: extrasOf(plan) }) } : { ok: false, reason: 'no_phrase', plan: null }
}

/** Состав игры для игрока и журнала: какие этапы будут и чего нет */
function stagesNote(plan) {
  const ids = buildRaceActs(plan, false).acts.map(a => a.id)
  const has = id => ids.includes(id)
  return [has('sprint') ? 'конвейер слов' : null, has('phrases') ? '«Скажи»' : 'без «Скажи» (нужна хотя бы одна доученная фраза)', has('boss') ? 'экзамен Мии' : plan.starter ? 'без экзамена (нужно 3 усвоенных слова, которым пора)' : null].filter(Boolean).join(' · ')
}

export default function RaceOverlay({ deps, isAdmin = false, resume = null, onClose }) {
  const [test, setTest] = useState(false)
  const [run] = useState(() => Date.now()) // семя игры: каждая открытая игра — свой порядок слов
  const [stand, setStand] = useState(false) // админ: игра со стенда (фикстура), а не из памяти
  const built = useMemo(() => (resume ? { ok: true, reason: null, due: 0, plan: resume } : isAdmin && stand ? standPlan() : buildGamePlan(deps, { test: isAdmin && test, run })), [deps, isAdmin, test, stand, run, resume])
  useEffect(() => { if (built.plan) pLog(`${planLogLine(summarizePlan(built.plan, deps ?? {}))} · этапы: ${stagesNote(built.plan)}${stand ? ' · план стенда' : ''}${resume ? ' · продолжение брошенной игры' : ''}`) }, [built.plan, deps, stand, resume])
  const node = useMemo(() => (built.plan ? { id: 'race-learn', type: 'rotate_phone', isHistory: false, typeData: { rotate_phone: { plan: built.plan } } } : null), [built.plan])
  const [status, setStatus] = useState({ phase: 'wait', busy: false, ready: false, problem: '' })
  const startRef = useRef(null)
  const playedRef = useRef(false)
  const idle = status.phase === 'wait' && !status.busy && status.ready
  const count = built.plan ? sprintWords(built.plan).length : 0
  const start = () => { playedRef.current = true; if (resume) clearResume(); startRef.current?.() }
  const done = useCallback(() => onClose(true), [onClose])

  return createPortal(
    <div className="rcSheet" data-testid="race-sheet">
      <div className="sayCenter">
        <p className="sayTitle">{resume ? 'Продолжаем игру' : 'Встряхни память'}</p>
        {built.plan
          ? <><p className="saySub">{resume ? 'С того этапа, где игра остановилась. Сыгранные слова уже в памяти' : <>В игре {words(count)}{built.due > 0 ? `, из них пора повторить: ${Math.min(built.due, count)}` : ''}</>}</p><p className="rcStages" data-testid="race-sheet-stages">{stand ? `Игра со стенда: ${RACE_TITLES[STAGES_ROUND]}` : stagesNote(built.plan)}</p></>
          : <p className="saySub" data-testid="race-sheet-why">{WHY[built.reason] ?? 'Игра пока не собирается'}</p>}
        {built.plan && <button type="button" className="sayBtn" onClick={start} disabled={!idle} data-testid="race-begin">{idle ? 'Начать' : status.phase === 'wait' ? 'Готовлю игру…' : 'Игра идёт'}</button>}
        {isAdmin && !resume && (
          <label className="rcTest">
            <input type="checkbox" checked={test} disabled={status.phase !== 'wait'} onChange={e => setTest(e.target.checked)} data-testid="race-test-mode" />
            <span>Режим теста (админ): порог слов не мешает, память и XP не пишутся</span>
          </label>
        )}
        {isAdmin && !resume && (
          <label className="rcTest">
            <input type="checkbox" checked={stand} disabled={status.phase !== 'wait'} onChange={e => setStand(e.target.checked)} data-testid="race-stand-mode" />
            <span>Игра со стенда (админ): полная игра на фикстуре, как кнопка в «Голосе»; память не пишется</span>
          </label>
        )}
        {node && <RotatePhoneModule node={node} bare forceDebug={isAdmin} startRef={startRef} onStatus={setStatus} onDone={done} />}
      </div>
      <RaceLoadHints plan={built.plan} on={!!built.plan && status.phase === 'wait'} />
      <button type="button" className="rcClose" onClick={() => onClose(playedRef.current)} aria-label="Закрыть" data-testid="race-sheet-close"><X size={20} /></button>
    </div>,
    document.body,
  )
}
