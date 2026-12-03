import { useMemo, useState } from 'react'
import DialogListener from './DialogListener.jsx'
import { judgeTurn } from '../engine/dialogJudge.js'

// Репетиция целевой фразы в чате ПЕРЕД сценой (подготовка перед заданием: одна попытка вслух без Мии — в кафе фраза уже «во рту»). Тот же круг-микрофон, что в сцене (DialogListener);
// можно ответить текстом или пропустить. Попытка одна и ничего не решает: onDone({ ok, heard, skipped }) — Пит отвечает в чате и даёт кнопку «в кафе» при любом исходе.
export default function DialogRehearse({ phrase, onDone }) {
  const [typing, setTyping] = useState(false)
  const [micKey, setMicKey] = useState(0)
  const turn = useMemo(() => ({ id: 'rehearse', intents: [{ id: 'phrase', say: String(phrase).toLowerCase().replace(/[.!?,]/g, ''), ideal: phrase, target: true }] }), [phrase])
  const heard = text => { const kind = judgeTurn(turn, text).kind; onDone({ ok: kind === 'intent', near: kind === 'near', heard: text }) }
  return (
    <div className="dlgRehearse" data-testid="dialog-rehearse">
      <DialogListener key={micKey} turn={turn} typing={typing} onHeard={heard} onCancel={() => setMicKey(k => k + 1)} />
      <div className="dlgActions">
        <button type="button" className="dlgBtn" data-popup-pass="" onClick={() => onDone({ skipped: true })}>Пропустить</button>
        <button type="button" className="dlgBtn dlgBtn--type" data-popup-pass="" onClick={() => setTyping(t => !t)} aria-pressed={typing}>{typing ? 'Микрофон' : 'Ответить текстом'}</button>
      </div>
    </div>
  )
}
