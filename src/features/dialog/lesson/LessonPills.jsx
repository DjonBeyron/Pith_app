import { Mic, Hand, Check, Ear } from 'lucide-react'
import { useLayoutEffect, useRef } from 'react'
import KeyText from './KeyText.jsx'
import { markKey } from './markPlan.js'

// Закрытый перевод (trOpen=false) прячет русские подписи пилюль. Столбик пилюль репетиции (PitLesson.jsx): текущие ответы шага или уезжающие прошлые (old — без нажатий, анимаций состояний и подсказки).
// Заливка — как у пилюли игры: ОДНА полоса на всю высоту пилюли растёт слева направо по доле сказанных слов (fill 0…1), сколько бы строк ни заняла фраза (владелец 2026-12-10:
// полосы по строкам выглядели сбоем — заливалась половина пилюли). Слева и справа у текста запас под значок микрофона, ухо и галочку.
// Второй проход (quick): справа на пилюле ухо — «послушать Пита» (onTap(i, true)); касание самой пилюли — Пит молчит, сразу говорит ученик.
function Pill({ p, i, old, you, hear, onTap, marks, trOpen }) {
  const ref = useRef(null)
  const pair = marks?.get(markKey(p.en)) ?? null
  useLayoutEffect(() => { // высота подписи: без неё текст пилюли стоит по центру (сдвиг на половину высоты), а при скрытии перевода плавно туда съезжает
    const b = ref.current, sm = b?.querySelector('small')
    if (!b) return
    const fresh = !b.style.getPropertyValue('--sh') // пилюля только что встала на ленту (в том числе копия, уезжающая вверх): сдвиг ставим без перехода, иначе текст «дёргается» вслед за пилюлей
    if (fresh) b.dataset.still = ''
    b.style.setProperty('--sh', `${sm ? sm.offsetHeight + 2 : 0}px`)
    if (fresh) { void b.offsetHeight; delete b.dataset.still }
  })
  const mine = p.s === 'lit' || p.s === 'lit ear' || p.s === 'done' // пилюля ученика: зелёная, по залитой части — тёмный текст
  const text = <><b><KeyText text={p.en} mark={pair?.[0]} /></b>{p.ru && <small aria-hidden={!trOpen || undefined}><KeyText text={p.ru} mark={pair?.[1]} side={1} /></small>}</>
  return (
    <button type="button" ref={ref} className="plsnPill" data-s={p.s || undefined} disabled={old || !you} onClick={() => onTap?.(i, false)} data-testid={old ? undefined : `lesson-pill-${i}`}>
      <span className="plsnClip"><span className="plsnFill" style={{ transform: `scaleX(${p.fill})` }} /></span>
      {p.s === 'lit ear' && <span className="plsnWaves" aria-hidden="true"><i /><i /><i /></span>}
      {text}
      {mine && <span className="plsnInk" aria-hidden="true" style={{ clipPath: `inset(0 ${(1 - p.fill) * 100}% 0 0)` }}>{text}</span>}
      {p.s === 'lit ear' && <i className="plsnMic"><Mic size={16} /></i>}
      {p.s === 'done' && <i className="plsnOk"><Check size={15} strokeWidth={3.5} /></i>}
      {hear && you && p.s !== 'done' && <i className="plsnHear" role="button" aria-label="Послушать Пита" onClick={e => { e.stopPropagation(); onTap?.(i, true) }} data-testid={`lesson-hear-${i}`}><Ear size={17} /></i>}
    </button>
  )
}

export default function LessonPills({ pills, old = false, you = false, ear = false, picked = -1, tapOnly = false, quick = false, onTap = null, stepKey = '', marks = null, trOpen = true }) {
  const hint = ear ? <><Mic size={15} /> говори</> : you && picked >= 0 ? <><Ear size={14} /> слушай Пита</>
    : quick && !tapOnly ? <><Hand size={14} /> нажми и говори · <Ear size={14} /> послушать</> : <><Hand size={14} /> {tapOnly ? 'нажми на пилюлю' : 'нажми на пилюлю, потом скажи её вслух'}</>
  return (
    <div className={`plsnPills${old ? ' plsnPills--old' : ''}`} aria-hidden={old || undefined} data-tr={trOpen ? undefined : 'off'}>
      {pills.map((p, i) => <Pill key={`${stepKey}-${p.en}`} p={p} i={i} old={old} you={you} hear={quick && !old} onTap={onTap} marks={marks} trOpen={trOpen} />)}
      {!old && !!pills.length && <p className="plsnHint" data-on={you ? '' : undefined} data-ear={ear ? '' : undefined} data-testid={you ? 'lesson-hint' : undefined}>{hint}</p>}
    </div>
  )
}
