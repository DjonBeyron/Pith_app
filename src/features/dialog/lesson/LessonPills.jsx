import { useLayoutEffect, useRef, useState } from 'react'
import { Mic, Hand, Check, Ear } from 'lucide-react'

// Столбик пилюль репетиции (PitLesson.jsx): текущие ответы шага или уезжающие прошлые (old — без нажатий, анимаций состояний и подсказки).
// Заливка — как у пилюли игры: полоса растёт слева направо по доле сказанных слов (fill 0…1). Фраза в две строки (владелец 2026-12-10) — полос столько же, сколько строк:
// верхняя заливается, пока говорят слова первой строки, потом нижняя (строки меряются по положению слов). Слева и справа у текста запас под значок микрофона и галочку.
const wordsOf = en => String(en).split(/\s+/).filter(Boolean)
const same = (a, b) => a.length === b.length && a.every((x, i) => x === b[i])

function Pill({ p, i, old, you, onTap }) {
  const words = wordsOf(p.en)
  const text = useRef(null)
  const [lines, setLines] = useState([words.length]) // сколько слов в каждой строке английской фразы
  useLayoutEffect(() => {
    const tops = [...(text.current?.children ?? [])].map(el => el.offsetTop), out = []
    tops.forEach((t, k) => { if (k && t === tops[k - 1]) out[out.length - 1]++; else out.push(1) })
    if (out.length) setLines(cur => (same(cur, out) ? cur : out))
  }, [p.en])
  const said = p.fill * words.length
  const bands = lines.map((n, k) => Math.min(1, Math.max(0, (said - lines.slice(0, k).reduce((a, b) => a + b, 0)) / n)))
  return (
    <button type="button" className="plsnPill" data-s={p.s || undefined} disabled={old || !you} onClick={() => onTap?.(i)} data-testid={old ? undefined : `lesson-pill-${i}`}>
      <span className="plsnClip">{bands.map((f, k) => <span key={k} className="plsnFill" style={{ top: `${(k / bands.length) * 100}%`, height: `${100 / bands.length}%`, transform: `scaleX(${f})` }} />)}</span>
      {p.s === 'lit ear' && <i className="plsnMic"><Mic size={16} /></i>}
      <b ref={text}>{words.map((w, k) => <span key={k}>{w}{k < words.length - 1 ? ' ' : ''}</span>)}</b>
      {p.ru && <small>{p.ru}</small>}
      {p.s === 'done' && <i className="plsnOk"><Check size={15} strokeWidth={3.5} /></i>}
    </button>
  )
}

export default function LessonPills({ pills, old = false, you = false, ear = false, picked = -1, tapOnly = false, onTap = null, stepKey = '' }) {
  return (
    <div className={`plsnPills${old ? ' plsnPills--old' : ''}`} aria-hidden={old || undefined}>
      {pills.map((p, i) => <Pill key={`${stepKey}-${p.en}`} p={p} i={i} old={old} you={you} onTap={onTap} />)}
      {!old && !!pills.length && <p className="plsnHint" data-on={you ? '' : undefined} data-ear={ear ? '' : undefined} data-testid={you ? 'lesson-hint' : undefined}>{ear ? <><Mic size={15} /> говори</> : you && picked >= 0 ? <><Ear size={14} /> слушай Пита</> : <><Hand size={14} /> {tapOnly ? 'нажми на пилюлю' : 'нажми на пилюлю, потом скажи её вслух'}</>}</p>}
    </div>
  )
}
