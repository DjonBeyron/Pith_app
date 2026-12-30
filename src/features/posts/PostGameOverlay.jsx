import { useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { X } from 'lucide-react'
import RotatePhoneModule from '../player/modules/rotate-phone/RotatePhoneModule.jsx'
import { postPlan } from './postGamePlan.js'
import { POST_TEXTS as T, fill } from './postTexts.js'
import '../../styles/say-aloud.css'
import '../../styles/learn-race.css'
import '../../styles/player/modules/race-load-hints.css' // узор слоя запуска
import '../../styles/posts-game.css'

// Слой настоящей игры «Встряхни память» на словах поста (portal в body) — по образцу слоя игры-знакомства (pitrace/intro/IntroOverlay.jsx):
// держит модуль игры (RotatePhoneModule bare) с планом поста (postGamePlan.js); тот греет звук и по тапу «Начать» открывает сцену
// с попапом «Голосом / Пальцами». Состояние знакомства не трогает, в память и XP ничего не пишет; счётчик XP игры скрыт классом
// html.postGame (posts-game.css) — не обещаем то, чего не начислим. onClose — игра закрыта (доиграна или брошена).
export default function PostGameOverlay({ words, seed, onClose, askAuto = null, forceDebug = false }) {
  const plan = useMemo(() => postPlan(words, seed), [words, seed])
  const node = useMemo(() => (plan ? { id: 'race-post', type: 'rotate_phone', isHistory: false, typeData: { rotate_phone: { plan } } } : null), [plan])
  const [status, setStatus] = useState({ phase: 'wait', busy: false, ready: false, problem: '' })
  const startRef = useRef(null)
  useEffect(() => {
    document.documentElement.classList.add('postGame')
    return () => document.documentElement.classList.remove('postGame')
  }, [])
  const idle = status.phase === 'wait' && !status.busy && status.ready

  return createPortal(
    <div className="rcSheet" data-testid="post-game-sheet">
      <div className="sayCenter">
        <p className="sayTitle">{T.raceTitle}</p>
        <p className="saySub" data-testid="post-game-sub">{fill(T.raceSub, { n: words.length })}</p>
        {status.problem && <p className="rcNeed" role="alert" data-testid="post-game-problem">{status.problem}</p>}
        <button type="button" className="sayBtn" onClick={() => startRef.current?.()} disabled={!idle} data-testid="post-game-begin">{idle ? T.raceBegin : status.phase === 'wait' ? T.raceWait : T.raceOn}</button>
        {node && <RotatePhoneModule node={node} bare forceDebug={forceDebug} startRef={startRef} onStatus={setStatus} onDone={onClose} askAuto={askAuto} />}
      </div>
      <button type="button" className="rcClose" onClick={onClose} aria-label={T.raceCloseAria} data-testid="post-game-close"><X size={20} /></button>
    </div>,
    document.body,
  )
}
