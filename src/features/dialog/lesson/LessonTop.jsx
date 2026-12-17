import { keyMask } from './keyPhrase.js'

// Фраза кафе сверху в репетиции (PitLesson.jsx): английская строка (печатается в такт голосу) и перевод под ней; ключевая фраза модуля — особым цветом.
// old — уезжающая фраза: едет вверх вместе с прошлыми пилюлями (та же анимация plsnOut, что у .plsnPills--old); enter — приезжает снизу вместе с новыми пилюлями (plsnIn).
export default function LessonTop({ top, keyPhrase = '', old = false, enter = false }) {
  const mask = top && !top.hidden ? keyMask(top.tokens, keyPhrase) : []
  return (
    <div className={`plsnTop${old ? ' plsnTop--old' : enter ? ' plsnTop--in' : ''}`} aria-hidden={old || undefined} data-testid={old ? undefined : 'lesson-top'}>
      {top && (top.hidden
        ? <p className="plsnEn plsnEn--blur">· · ·</p>
        : <p className="plsnEn">{top.tokens.map((w, i) => <span key={i} data-on={i < top.shown ? '' : undefined} className={mask[i] ? 'plsnKey' : undefined}>{w} </span>)}</p>)}
      {top?.ru && <p className="plsnRu">{top.ru}</p>}
    </div>
  )
}
