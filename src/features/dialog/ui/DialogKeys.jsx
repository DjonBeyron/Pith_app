import { memo, useEffect, useMemo, useRef, useState } from 'react'
import { ArrowUp } from 'lucide-react'
import TypeWordKeyboard from '../../player/panels/type-word/TypeWordKeyboard.jsx'
import { keyboardModel, appendChar, removeLast, needsShift } from '../../../shared/lib/typeWordKeys.js'
import { keyLetters } from './dialogKeyLetters.js'
import '../../../styles/dialog-keys.css'

const MAX = 90 // длиннее ответа в сцене не бывает

// Ответ текстом в сцене финала — клавиатура ПРИЛОЖЕНИЯ (та же, что «Напечатай слово»), а не системная (владелец 2026-12-17: системная ломала вёрстку): строка набранного, «отправить»
// и три ряда букв с пробелом. Горят только буквы принимаемых ответов хода (hints = engine/dialogAnswerTexts.js, keyLetters); знаков препинания нет. С компьютера можно печатать и обычной клавиатурой (Enter — отправить).
// on — слой виден и ход ученика; onSend(text) — ответ; onBusy(bool) — ученик печатает (Пит не торопит подсказкой).
function DialogKeys({ hints = null, on, onSend, onBusy }) {
  const model = useMemo(() => keyboardModel(keyLetters(hints)), [hints])
  const [typed, setTyped] = useState('')
  const lit = useMemo(() => new Set(model.rows.flat().filter(k => k.lit).map(k => k.ch)), [model])
  const key = ch => setTyped(t => appendChar(t, ch, MAX))
  const send = () => { const t = typed.trim(); if (!t) return; setTyped(''); onSend(t) }
  const live = useRef({}); useEffect(() => { live.current = { lit, send } })
  useEffect(() => { onBusy?.(!!typed) }, [typed, onBusy])
  useEffect(() => {
    if (!on) return undefined
    const onKey = e => {
      if (e.ctrlKey || e.metaKey || e.altKey) return
      const ch = e.key.length === 1 ? e.key.toLowerCase() : ''
      if (e.key === 'Enter') { e.preventDefault(); live.current.send() } else if (e.key === 'Backspace') { e.preventDefault(); setTyped(removeLast) } else if (ch === ' ' || live.current.lit.has(ch)) { e.preventDefault(); setTyped(t => appendChar(t, ch, MAX)) }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [on])
  return (
    <div className="dlgLayer dlgLayer--type dlgKeys" inert={!on || undefined} aria-label="Ответ текстом" data-testid="dialog-keys">
      <div className="dlgKeysRow">
        <p className="dlgKeysText" data-empty={typed ? undefined : ''} data-testid="dialog-typed" aria-live="off"><span>{typed ? <>{typed}<em className={`dlgCaret${on ? ' is-on' : ''}`} aria-hidden="true" /></> : <><em className={`dlgCaret${on ? ' is-on' : ''}`} aria-hidden="true" /><u>Your answer…</u></>}</span></p>
        <button type="button" className="dlgKeysSend" disabled={!typed.trim()} onMouseDown={e => e.preventDefault()} onClick={send} aria-label="Ответить" data-testid="dialog-send"><ArrowUp size={20} strokeWidth={2.6} aria-hidden="true" /></button>
      </div>
      <TypeWordKeyboard model={model} disabled={!on} shift={needsShift(typed)} onKey={key} onBackspace={() => setTyped(removeLast)} />
    </div>
  )
}

export default memo(DialogKeys)
