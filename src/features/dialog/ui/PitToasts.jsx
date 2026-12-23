import { memo, useEffect, useLayoutEffect, useRef, useState } from 'react'

// Всплывающие сообщения Пита — окно того же вида и в том же месте, что «Просьба от Пита» (PitTask; владелец 2026-12-20), сообщения строками внутри; onLive(true) — окно показано (окно задач уступает). Раньше: пузыри слева от аватара (владелец 2026-12-03): подсказки появляются ПО ОЧЕРЕДИ, через несколько секунд плавно гаснут,
// гаснут и при ответе ученика (hideKey); прочитать их потом можно в чате Пита — там они уже лежат (историю собирает экран). Рядом с аватаром висит НЕ БОЛЬШЕ ДВУХ: приходит третье —
// самое старое улетает вверх за край экрана, остальные плавно поднимаются на его место. notes — все заметки сцены [{ id, text }], новые — в конце.
const STAGGER_MS = 900
const LIFE_MS = 9000
const WORD_MS = 4500 // плашка перевода слова: читается мгновенно
const OUT_MS = 450
const MAX = 2

function PitToasts({ notes, hideKey, onLive = null, onWord = null }) { // note.word — перевод нажатого слова: компактная плашка одна (вытесняет прочие), onWord(id | null) — какая из них на экране
  const [live, setLive] = useState([]) // { id, text, out — гаснет, up — улетает вверх }
  const seen = useRef(0)
  const boxRef = useRef(null)
  const timers = useRef(new Set())
  const later = (fn, ms) => { const t = setTimeout(() => { timers.current.delete(t); fn() }, ms); timers.current.add(t) }
  const fade = id => { setLive(l => l.map(x => (x.id === id ? { ...x, out: true } : x))); later(() => setLive(l => l.filter(x => x.id !== id)), OUT_MS) }
  const push = n => {
    setLive(l => {
      if (n.word) return [{ id: n.id, text: n.text, word: true }]
      const rest = l.filter(x => !x.word), stay = rest.filter(x => !x.out && !x.up), drop = stay.length >= MAX ? stay[0].id : null
      return [...rest.map(x => (x.id === drop ? { ...x, up: true } : x)), { id: n.id, text: n.text }]
    })
    later(() => setLive(l => l.filter(x => !x.up)), OUT_MS)
    later(() => fade(n.id), n.word ? WORD_MS : LIFE_MS)
  }
  useEffect(() => {
    const fresh = notes.slice(seen.current)
    seen.current = notes.length
    fresh.forEach((n, i) => later(() => push(n), i * STAGGER_MS))
  }, [notes]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { // ученик ответил: всё, что висит, плавно гаснет; то, что ещё не появилось, не появится
    for (const t of timers.current) clearTimeout(t)
    timers.current.clear()
    setLive(l => l.map(x => ({ ...x, out: true }))) // eslint-disable-line react-hooks/set-state-in-effect
    later(() => setLive([]), OUT_MS)
  }, [hideKey])
  useLayoutEffect(() => { // улетающее сообщение освобождает место плавно: отрицательный отступ на свою высоту — нижние поднимаются, а не прыгают
    for (const el of boxRef.current?.querySelectorAll('.dlgToast.is-up:not([data-m])') ?? []) { el.dataset.m = ''; el.style.marginTop = `${-(el.offsetHeight + 6)}px` }
  }, [live])
  useEffect(() => () => { for (const t of timers.current) clearTimeout(t) }, [])
  const up = live.some(x => !x.out)
  useEffect(() => { onLive?.(up) }, [up, onLive])
  const wordId = live.find(x => x.word && !x.out)?.id ?? null
  useEffect(() => { onWord?.(wordId) }, [wordId, onWord])
  return (
    <div className={`dlgToasts${up ? ' is-up' : ''}${live.some(x => x.word) ? ' is-word' : ''}`} aria-hidden={!up} ref={boxRef} role="status" aria-live="polite" data-testid="dialog-pit-toasts">
      {live.map(t => <p key={t.id} className={`dlgToast${t.out ? ' is-out' : ''}${t.up ? ' is-up' : ''}`}>{t.text}</p>)}
    </div>
  )
}

export default memo(PitToasts)
