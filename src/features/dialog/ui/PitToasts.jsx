import { memo, useEffect, useRef, useState } from 'react'

// Всплывающие сообщения Пита у его аватара (слева от него, пузыри как в чате; владелец 2026-12-03): подсказки появляются ПО ОЧЕРЕДИ, через несколько секунд плавно гаснут,
// гаснут и при ответе ученика (hideKey); прочитать их потом можно в чате Пита — там они уже лежат (историю собирает экран). notes — все заметки сцены [{ id, text }], новые — в конце.
const STAGGER_MS = 900
const LIFE_MS = 9000
const OUT_MS = 450
const MAX = 3

function PitToasts({ notes, hideKey }) {
  const [live, setLive] = useState([]) // { id, text, out }
  const seen = useRef(0)
  const timers = useRef(new Set())
  const later = (fn, ms) => { const t = setTimeout(() => { timers.current.delete(t); fn() }, ms); timers.current.add(t) }
  const fade = id => { setLive(l => l.map(x => (x.id === id ? { ...x, out: true } : x))); later(() => setLive(l => l.filter(x => x.id !== id)), OUT_MS) }
  useEffect(() => {
    const fresh = notes.slice(seen.current)
    seen.current = notes.length
    fresh.forEach((n, i) => later(() => { setLive(l => [...l, { id: n.id, text: n.text, out: false }].slice(-MAX)); later(() => fade(n.id), LIFE_MS) }, i * STAGGER_MS))
  }, [notes]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { // ученик ответил: всё, что висит, плавно гаснет; то, что ещё не появилось, не появится
    for (const t of timers.current) clearTimeout(t)
    timers.current.clear()
    setLive(l => l.map(x => ({ ...x, out: true }))) // eslint-disable-line react-hooks/set-state-in-effect
    later(() => setLive([]), OUT_MS)
  }, [hideKey])
  useEffect(() => () => { for (const t of timers.current) clearTimeout(t) }, [])
  if (!live.length) return null
  return (
    <div className="dlgToasts" role="status" aria-live="polite" data-testid="dialog-pit-toasts">
      {live.map(t => <p key={t.id} className={`dlgToast${t.out ? ' is-out' : ''}`}>{t.text}</p>)}
    </div>
  )
}

export default memo(PitToasts)
