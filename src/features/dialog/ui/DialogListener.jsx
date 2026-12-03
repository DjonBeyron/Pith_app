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
// не «пустела» при уезде вниз. typing — режим «ответить текстом» (кнопка в нижней панели; владелец 2026-12-01): круг-микрофон ПЛАВНО заменяется окном ввода на том же месте, ничего не
// поднимается; нет распознавания (Firefox, отказ микрофона) — окно ввода тоже доступно.
function DialogListener({ turn, onHeard, onCancel = null, onBusy = null, listening = true, typing = false }) { // onBusy(true) — идёт запись (экран не показывает подсказку «молчишь» поверх говорящего)
  const data = useMemo(() => dialogSayData(turn), [turn])
  const sp = useSayPhrase({ data })
  const pop = useHudPopupExit(sp.phase === 'explain')
  const micTarget = micVisualState({ ...sp.access, phase: sp.phase })
  const micState = useDelayedMicState(micTarget, { settled: sp.perm.isChecked(), noAccess: !hasMicAccess(sp.access), opened: sp.view?.status === 'listening', popup: sp.phase === 'explain' })
  const visualPhase = micState === 'locked' && micTarget === 'active' ? 'idle' : sp.phase
  const mic = micLabel({ phase: visualPhase, fallbackReason: sp.fallbackReason, go: sp.go, locked: micState === 'locked' })
  useSayAutoPopup({ visible: listening, phase: sp.phase, open: sp.openExplain, wanted: autoPopupWanted({ visible: listening, phase: sp.phase, taps: sp.taps, micState: micTarget, decision: sp.perm.decide() }) })
  useEffect(() => { onBusy?.(sp.phase === 'run') }, [sp.phase, onBusy])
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
  // Повторный тап по микрофону во время записи ВЫКЛЮЧАЕТ его (владелец 2026-12-01): запись гасится без ответа и без штрафа — экран пересоздаёт слушатель (onCancel), микрофон снова готов. Защита от двойного тапа — 400 мс.
  const tap = () => {
    if (sp.phase === 'run' && onCancel && Date.now() - tapAt.current > 400) { dlog('mic', { cancel: true, ms: Date.now() - tapAt.current }); onCancel(); return }
    tapAt.current = Date.now(); dlog('mic', { tap: true, phase: sp.phase, state: micState, access: sp.access?.checked ? sp.access : 'не проверен' }); sp.tapMic()
  }
  const [typed, setTyped] = useState('')
  const inputRef = useRef(null)
  useEffect(() => { if (typing && listening) inputRef.current?.focus({ preventScroll: true }) }, [typing, listening])
  useEffect(() => { if (typing && sp.phase === 'explain') sp.cancelExplain() }, [typing, sp.phase]) // eslint-disable-line react-hooks/exhaustive-deps -- выбрали ввод текстом: попап про микрофон не нужен
  const noMic = !!sp.fallbackReason
  const submit = e => { e.preventDefault(); if (typed.trim()) { dlog('you', { typed: true }); onHeard(typed.trim()); setTyped('') } }
  return (
    <div className="dlgListener" data-no-unlock data-mode={typing ? 'type' : 'voice'}>
      <div className="dlgLayer dlgLayer--voice" inert={typing || undefined}>
        <div className="sayPanel dlgMicPanel">
          <div className="sayInner">
            <div className="sayBody dlgMicBody">
              <SayStage label={mic.label} mode={mic.mode} state={micState} level={sp.level} disabled={noMic || !listening || typing} onTap={tap} />
            </div>
          </div>
        </div>
      </div>
      <form className="dlgLayer dlgLayer--type" onSubmit={submit} inert={!typing || undefined} aria-label="Ответ текстом">
        <p className="dlgTypeHint">{noMic ? 'Микрофона нет — напиши ответ' : 'Напиши ответ по-английски'}</p>
        <div className="dlgType">
          <input ref={inputRef} value={typed} onChange={e => setTyped(e.target.value)} placeholder="Your answer…" aria-label="Ответ текстом" autoCapitalize="sentences" autoComplete="off" enterKeyHint="send" />
          <button type="submit" disabled={!typed.trim()}>Ответить</button>
        </div>
      </form>
      {pop.shown && <SayMicPopup kind={sp.explainKind} closing={pop.closing} onConfirm={sp.confirmExplain} onCancel={sp.cancelExplain} />}
    </div>
  )
}

export default memo(DialogListener)
