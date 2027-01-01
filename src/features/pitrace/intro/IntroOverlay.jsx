import { useState, useMemo, useRef, useEffect } from 'react'
import { createPortal } from 'react-dom'
import { X } from 'lucide-react'
import RotatePhoneModule from '../../player/modules/rotate-phone/RotatePhoneModule.jsx'
import { introPlaying, introAborted, introPlayed } from '../../../shared/api/introApi.js'
import { pLog } from '../../../shared/lib/debug.js'
import { plural } from '../../../shared/lib/plural.js'
import { introReady, WHY_TEXT } from './introReady.js'
import { createIntroSession } from './introSession.js'
import { onIntroResult, onIntroSaid, onIntroPass } from './introFinish.js'
import RaceLoadHints from '../load/RaceLoadHints.jsx'
import '../../../styles/say-aloud.css'
import '../../../styles/learn-race.css'

// Слой игры-знакомства — первой игры «Встряхни память» для нового пользователя (portal в body). Вход для ленты (этап 3): <IntroOverlay ready={…} onDone={outcome => …} onClose={info => …} />.
// Держит модуль игры (RotatePhoneModule bare) с планом знакомства (introPlan.js): тот проверяет слух, греет звук и по тапу «Начать» (жест) открывает сцену с попапом «Голосом / Пальцами».
//  • ready — ответ introReady() (лента уже получила его перед приглашением); не передан — слой грузит сам. Игра не собирается — честная причина и кнопка закрытия.
//  • состояние знакомства ведёт сам слой: «Начать» → introPlaying; игра дошла до итога → introPlayed(итог); вышел посреди игры → introAborted (следующая игра — заново) и onClose.
//  • outcome — introOutcome.js: { mode, signal, metrics, words, mistakes }. Его получают два колбэка — этап 4 берёт любой:
//      onSaid(outcome) — Пит договорил «Отлично, теперь я знаю, с чего начать» (экран итога игры ещё не показан): можно сразу вести во вкладку «Моя память», сняв слой (игра закроется сама);
//      onDone(outcome) — ученик посмотрел экран итога игры и нажал «Дальше» (сцена игры уже закрыта). Слой сняли по onSaid — onDone не придёт.
//  • onClose({ started, aborted }) — слой закрыт без сыгранной игры: started — «Начать» нажимали; aborted — вышел посреди игры.
//  • closable={false} — без крестика (замок первого посещения: отказаться можно только кнопкой «Не сейчас» приглашения в ленте).
// «Сыграна до итога» — пришёл счёт игры (introFinish.onIntroResult шлёт его на экране итога): выход раньше счёта не шлёт, поэтому брошенная игра итогом не станет. Логика — introSession.js.
const INTRO_HINT_PLAN = { intro: true } // пока план грузится, подсказки уже идут
const readHudXp = () => parseInt(document.querySelector('[data-testid="wl-xp"]')?.textContent ?? '', 10) || 0 // счётчик XP игры (WordLaneXp.jsx): «N XP»
const wordsGen = n => `${n} ${plural(n, 'слова', 'слов', 'слов')}` // «до 15 слов»: игра может закончиться раньше (ранняя остановка, introStop.js)

export default function IntroOverlay({ ready = null, onDone, onSaid, onClose, closable = true, forceDebug = false, askAuto = null, deps = {} }) {
  const { loadReady = introReady, api = { introPlaying, introAborted, introPlayed } } = deps
  const [game, setGame] = useState(ready)
  useEffect(() => {
    if (ready) return undefined
    let live = true
    loadReady().then(g => { if (live) setGame(g) })
    return () => { live = false }
  }, [ready, loadReady])
  const plan = game?.ok ? game.plan : null
  const node = useMemo(() => (plan ? { id: 'race-intro', type: 'rotate_phone', isHistory: false, typeData: { rotate_phone: { plan } } } : null), [plan])
  const [status, setStatus] = useState({ phase: 'wait', busy: false, ready: false, problem: '' })
  const startRef = useRef(null)
  const [ses] = useState(() => { // ход игры: сыграна / брошена (introSession.js); свежие колбэки и лесенку слой кладёт в его коробку
    const box = { onDone: null, onSaid: null, onClose: null, ladder: [] }
    return { box, ...createIntroSession({ api, ladder: () => box.ladder, handlers: () => box, log: pLog, hud: readHudXp }) }
  })
  useEffect(() => { Object.assign(ses.box, { onDone, onSaid, onClose, ladder: game?.ladder ?? [] }) })
  useEffect(() => onIntroResult(ses.result), [ses])
  useEffect(() => onIntroSaid(ses.said), [ses])
  useEffect(() => onIntroPass(ses.pass), [ses])
  const idle = status.phase === 'wait' && !status.busy && status.ready
  const start = () => { ses.start(); startRef.current?.() }

  return createPortal(
    <div className="rcSheet" data-testid="intro-sheet">
      <div className="sayCenter">
        <p className="sayTitle">Встряхни память</p>
        {!game && <p className="saySub" data-testid="intro-loading">Готовлю игру…</p>}
        {game && !plan && <p className="saySub" data-testid="intro-why">{WHY_TEXT[game.why] ?? 'Игра пока не собирается'}</p>}
        {plan && <p className="saySub" data-testid="intro-sub">Небольшая игра: до {wordsGen(game.ladder.length)}, от простых к трудным</p>}
        {plan && status.problem && <p className="rcNeed" role="alert" data-testid="intro-problem">{status.problem}</p>}
        {plan && <button type="button" className="sayBtn" onClick={start} disabled={!idle} data-testid="intro-begin">{idle ? 'Начать' : status.phase === 'wait' ? 'Готовлю игру…' : 'Игра идёт'}</button>}
        {node && <RotatePhoneModule node={node} bare forceDebug={forceDebug} startRef={startRef} onStatus={setStatus} onDone={ses.gameDone} askAuto={askAuto} />}
      </div>
      <RaceLoadHints plan={plan ?? INTRO_HINT_PLAN} on={status.phase === 'wait' && (!game || !!plan)} />
      {(closable || (game && !plan)) && <button type="button" className="rcClose" onClick={ses.close} aria-label="Закрыть" data-testid="intro-close"><X size={20} /></button>}
    </div>,
    document.body,
  )
}
