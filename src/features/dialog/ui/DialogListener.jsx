import { memo, useEffect, useMemo, useRef, useState } from 'react'
import SayStage from '../../player/panels/say-phrase/SayStage.jsx'
import SayMicPopup from '../../player/panels/say-phrase/SayMicPopup.jsx'
import { useSayPhrase } from '../../player/panels/say-phrase/useSayPhrase.js'
import { useSayAutoPopup } from '../../player/panels/say-phrase/useSayAutoPopup.js'
import { useDelayedMicState } from '../../player/panels/say-phrase/useDelayedMicState.js'
import { useHudPopupExit } from '../../../app/hudPopupState.js'
import { micLabel } from '../../../shared/lib/speech/sayMic.js'
import { micVisualState, hasMicAccess } from '../../../shared/lib/speech/sayMicState.js'
import { autoPopupWanted } from '../../../shared/lib/speech/sayAutoPopup.js'
import { dialogSayData } from './dialogSayData.js'
import { dlog } from './dialogLog.js'

// Круг-микрофон хода диалога: те же компоненты и хук, что «Сказать фразу» и голосовое задание сцены (SayStage / SayMicPopup / useSayPhrase, вид
// круга — micVisualState + useDelayedMicState). Один тап — слушает, остановка сама (Vosk — по концу речи). Здесь только проводка: результат
// попытки отдаётся наверх ОДИН раз (onHeard(text), пустая строка — тишина), а решает, верно ли сказано, режиссёр диалога. Экран пересоздаёт
// слушатель на каждую попытку (key), поэтому счёт неудач «Сказать фразу» (три тишины подряд закрывают микрофон) тут не копится.
// listening — ждём ответа (панель выехала): пока говорит Мия/Пит, круг заблокирован, попап разрешения не всплывает. Слушатель смонтирован всегда, чтобы панель
// не «пустела» при уезде вниз. allowTyping — только админский тест: поле «ввести ответ текстом» (без микрофона, на десктопе). Нет распознавания (Firefox, отказ) — тоже поле.
function DialogListener({ turn, onHeard, listening = true, allowTyping = false }) {
  const data = useMemo(() => dialogSayData(turn), [turn])
  const sp = useSayPhrase({ data })
  const pop = useHudPopupExit(sp.phase === 'explain')
  const micTarget = micVisualState({ ...sp.access, phase: sp.phase })
  const micState = useDelayedMicState(micTarget, { settled: sp.perm.isChecked(), noAccess: !hasMicAccess(sp.access), opened: sp.view?.status === 'listening', popup: sp.phase === 'explain' })
  const visualPhase = micState === 'locked' && micTarget === 'active' ? 'idle' : sp.phase
  const mic = micLabel({ phase: visualPhase, fallbackReason: sp.fallbackReason, go: sp.go, locked: micState === 'locked' })
  useSayAutoPopup({ visible: listening, phase: sp.phase, open: sp.openExplain, wanted: autoPopupWanted({ visible: listening, phase: sp.phase, taps: sp.taps, micState: micTarget, decision: sp.perm.decide() }) })
  const was = useRef(sp.phase)
  const spRef = useRef(sp)
  const tapAt = useRef(0)
  useEffect(() => { spRef.current = sp })
  useEffect(() => {
    const before = was.current
    was.current = sp.phase
    if (before === sp.phase) return
    const cur = spRef.current
    dlog('mic', { phase: `${before}→${sp.phase}`, engine: cur.engine, ...(cur.errorCode ? { error: cur.errorCode } : {}), ...(cur.fallbackReason ? { fallback: cur.fallbackReason } : {}), ...(before === 'run' ? { ms: Date.now() - tapAt.current, heard: cur.verdict?.heard ?? '' } : {}) })
    if (before !== 'run') return
    if (sp.phase === 'passed' || sp.phase === 'failed') onHeard(cur.verdict?.heard ?? '')
  }, [sp.phase, onHeard])
  const tap = () => { tapAt.current = Date.now(); dlog('mic', { tap: true, phase: sp.phase, state: micState, access: sp.access?.checked ? sp.access : 'не проверен' }); sp.tapMic() }
  const [typed, setTyped] = useState('')
  const noMic = !!sp.fallbackReason
  const submit = e => { e.preventDefault(); if (typed.trim()) { onHeard(typed.trim()); setTyped('') } }
  return (
    <div className="dlgListener" data-no-unlock>
      <div className="sayPanel dlgMicPanel">
        <div className="sayInner">
          <div className="sayBody dlgMicBody">
            <SayStage label={mic.label} mode={mic.mode} state={micState} level={sp.level} disabled={noMic || !listening} onTap={tap} />
          </div>
        </div>
      </div>
      {pop.shown && <SayMicPopup kind={sp.explainKind} closing={pop.closing} onConfirm={sp.confirmExplain} onCancel={sp.cancelExplain} />}
      {(allowTyping || noMic) && (
        <form className="dlgType" onSubmit={submit}>
          <input value={typed} onChange={e => setTyped(e.target.value)} placeholder={noMic ? 'Микрофона нет — напиши ответ' : 'или введи ответ текстом (тест)'} aria-label="Ответ текстом" />
          <button type="submit" disabled={!typed.trim()}>Сказать</button>
        </form>
      )}
    </div>
  )
}

export default memo(DialogListener)
