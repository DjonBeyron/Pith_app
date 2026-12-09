import { Mic, Hand, Check, Ear } from 'lucide-react'

// Столбик пилюль репетиции (PitLesson.jsx): текущие ответы шага или уезжающие прошлые (old — без нажатий, анимаций состояний и подсказки). Сказанные слова закрашиваются ПО СЛОВАМ
// (владелец 2026-12-09: заливка по ширине пилюли не попадала в границы слов и не годится для фразы в две строки): fill — доля сказанных слов; вся пилюля заливается только на «засчитано» / примере Пита.
// Слева и справа у текста запас под значок микрофона и галочку — они текст не перекрывают.
const wordsOf = en => String(en).split(/\s+/).filter(Boolean)

export default function LessonPills({ pills, old = false, you = false, ear = false, picked = -1, tapOnly = false, onTap = null, stepKey = '' }) {
  return (
    <div className={`plsnPills${old ? ' plsnPills--old' : ''}`} aria-hidden={old || undefined}>
      {pills.map((p, i) => {
        const words = wordsOf(p.en), on = Math.round(p.fill * words.length)
        return (
          <button type="button" key={`${stepKey}-${p.en}`} className="plsnPill" data-s={p.s || undefined} data-mine={p.mine ? '' : undefined} disabled={old || !you} onClick={() => onTap?.(i)} data-testid={old ? undefined : `lesson-pill-${i}`}>
            <span className="plsnClip"><span className="plsnFill" style={{ transform: `scaleX(${p.fill >= 1 ? 1 : 0})` }} /></span>
            {p.s === 'lit ear' && <i className="plsnMic"><Mic size={16} /></i>}
            <b>{words.map((w, k) => <span key={k} data-on={k < on ? '' : undefined}>{w}{k < words.length - 1 ? ' ' : ''}</span>)}</b>
            {p.ru && <small>{p.ru}</small>}
            {p.s === 'done' && <i className="plsnOk"><Check size={15} strokeWidth={3.5} /></i>}
          </button>
        )
      })}
      {!old && !!pills.length && <p className="plsnHint" data-on={you ? '' : undefined} data-ear={ear ? '' : undefined} data-testid={you ? 'lesson-hint' : undefined}>{ear ? <><Mic size={15} /> говори</> : you && picked >= 0 ? <><Ear size={14} /> слушай Пита</> : <><Hand size={14} /> {tapOnly ? 'нажми на пилюлю' : 'нажми на пилюлю, потом скажи её вслух'}</>}</p>}
    </div>
  )
}
