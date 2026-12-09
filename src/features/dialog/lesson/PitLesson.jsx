import { useEffect, useMemo, useRef, useState } from 'react'
import { ChevronLeft, Mic, Hand, Check, Ear } from 'lucide-react'
import WordLaneCat from '../../player/modules/rotate-phone/WordLaneCat.jsx'
import { voskRuntime } from '../../../shared/lib/vosk/voskRuntime.js'
import { lessonBeats } from './lessonScript.js'
import { createLessonRun } from './lessonRun.js'
import { createLessonVoice } from './lessonVoice.js'
import { createLessonHear } from './lessonHear.js'
import { playSound } from '../../../shared/lib/sounds.js'
import { haptic } from '../../../shared/lib/haptics.js'
import { pLog } from '../../../shared/lib/debug.js'
import '../../../styles/dialog-lesson.css'

// Репетиция с Питом перед кафе (владелец 2026-12-09): экран в стиле игры «Встряхни память» (тёмный фон, лента с нитями, пилюли-капсулы, Пит внизу), но это не игра на скорость,
// а личный урок: Пит проходит разговор по шагам (lessonRun.js). Сверху — фраза кафе, печатается в такт его голосу, под ней перевод; пилюли-ответы всегда приезжают по ленте СНИЗУ и встают в центре,
// уезжают вверх. Ход ученика: касание пилюли — она белая и «заряжается», пока Пит говорит «попробуй сказать» + фразу; потом включается микрофон (значок в пилюле, пульс, подпись «говори») —
// слова заливают пилюлю; засчитано — цветная галочка и кольца наружу. Субтитров над Питом нет (текст — только у неозвученной реплики). Точки шагов: половина — первый проход, целая — второй.
// ready — промис «звук запущен» (dialogSound.begin в касании по карточке). onDone({ done, picks }) — пройдено; onClose({ part }) — вышли стрелкой (part — доля пройденных шагов).
// Слух: модель Vosk грузится дольше нескольких секунд — это НЕ «слуха нет» (так ответ засчитывался сразу по касанию); касаниями урок идёт, только если модели нет совсем или микрофон отказал.
const VOSK_WAIT_MS = 2500
export default function PitLesson({ lesson, voice, srcOf = null, ready = null, onDone, onClose }) {
  const [st, setSt] = useState(null)
  const cat = useRef(null), runRef = useRef(null)
  const beats = useMemo(() => lessonBeats(lesson), [lesson])
  const live = useRef({ voice, srcOf, onDone })
  useEffect(() => { live.current = { voice, srcOf, onDone } })
  useEffect(() => {
    let dead = false
    const release = voskRuntime.acquire('lesson')
    const speech = createLessonVoice({
      voice: live.current.voice, srcOf: u => live.current.srcOf?.(u),
      onMouth: lv => { const c = cat.current; if (!c) return; if (lv == null) { c.mouth(0); c.talking(false); c.look.lineEnd() } else { c.talking(true); c.mouth(lv) } },
    })
    let run = null
    const hear = createLessonHear({ onWord: (i, d) => run?.heard.word(i, d), onPhrase: i => run?.heard.phrase(i), onStray: (i, whole) => run?.heard.stray(i, whole), onOff: why => { pLog(`[lesson] слух выключен: ${why}`); run?.heard.off() } })
    run = createLessonRun({ beats, noTap: lesson.noTap, tries: lesson.tries, voice: speech, hear, show: s => { if (!dead) setSt(s) } })
    runRef.current = run
    Promise.all([Promise.resolve(ready).catch(() => null), voskRuntime.whenSettled(VOSK_WAIT_MS).catch(() => null)]).then(([, vosk]) => {
      if (dead) return null
      pLog(`[lesson] слух: ${vosk ? (vosk.ok ? 'готов' : `${vosk.reason} — ${vosk.text ?? ''}`) : 'нет ответа'}`)
      if (vosk && vosk.ok === false && vosk.reason !== 'timeout') run.heard.off() // модели слуха нет совсем: касания (не успела прогреться — слушатель дождётся её сам)
      return run.start()
    }).then(res => { if (!dead && res?.done) live.current.onDone?.(res) })
    return () => { dead = true; run.stop(); release(); runRef.current = null }
  }, [beats, lesson.noTap, lesson.tries, ready])
  const won = st?.pills.some(p => p.s === 'done') ? `${st.at}-${st.quick ? 'q' : 's'}` : ''
  useEffect(() => { if (!won) return; cat.current?.react('love', 1300, true); playSound('answer-correct', 'урок с Питом'); haptic(25) }, [won]) // фраза засчитана: Пит рад, звук и отдача
  const you = st?.phase === 'you', ear = you && st.pills.some(p => p.s === 'lit ear')
  useEffect(() => { if (ear) haptic(18) }, [ear]) // микрофон включился: пора говорить
  const close = () => onClose?.({ part: st ? st.dots.filter(Boolean).length / Math.max(1, st.of) : 0 })
  return (
    <div className="wl plsn" data-lane={st?.lane ?? 'none'} data-quick={st?.quick ? '' : undefined} data-testid="pit-lesson">
      <div className="wlStage">
        <div className="plsnEdges" aria-hidden="true" />
        <div className="plsnThreads" aria-hidden="true" />
        <button type="button" className="plsnBack" onClick={close} aria-label="Назад" data-testid="lesson-back"><ChevronLeft size={18} /></button>
        {st && <div className="plsnDots" aria-hidden="true">{Array.from({ length: st.of }, (_, i) => <i key={i} data-v={st.dots[i] || undefined} data-at={i === st.at - 1 ? '' : undefined} />)}</div>}
        <div className="plsnTop" data-testid="lesson-top">
          {st?.top && (st.top.hidden
            ? <p className="plsnEn plsnEn--blur">· · ·</p>
            : <p className="plsnEn">{st.top.tokens.map((w, i) => <span key={i} data-on={i < st.top.shown ? '' : undefined}>{w} </span>)}</p>)}
          {st?.top?.ru && <p className="plsnRu">{st.top.ru}</p>}
        </div>
        <div className="plsnPills">
          {st?.pills.map((p, i) => (
            <button type="button" key={`${st.at}-${st.quick ? 'q' : 's'}-${p.en}`} className="plsnPill" data-s={p.s || undefined} data-mine={p.mine ? '' : undefined} disabled={!you} onClick={() => { haptic(12); runRef.current?.tap(i) }} data-testid={`lesson-pill-${i}`}>
              <span className="plsnClip"><span className="plsnFill" style={{ transform: `scaleX(${p.fill})` }} /></span>
              {p.s === 'lit ear' && <i className="plsnMic"><Mic size={16} /></i>}
              <b>{p.en}</b>
              {p.ru && <small>{p.ru}</small>}
              {p.s === 'done' && <i className="plsnOk"><Check size={15} strokeWidth={3.5} /></i>}
            </button>
          ))}
          {!!st?.pills.length && <p className="plsnHint" data-on={you ? '' : undefined} data-ear={ear ? '' : undefined} data-testid={you ? 'lesson-hint' : undefined}>{ear ? <><Mic size={15} /> говори</> : you && st.picked >= 0 ? <><Ear size={14} /> слушай Пита</> : <><Hand size={14} /> {st.tapOnly ? 'нажми на пилюлю' : 'нажми на пилюлю, потом скажи её вслух'}</>}</p>}
        </div>
        {st?.sub && <p className="plsnSub" data-testid="lesson-sub">{st.sub}</p>}
        <button type="button" className="plsnSkip" onClick={() => runRef.current?.skip()} aria-label="Пропустить реплику Пита" data-testid="lesson-skip" />
        <WordLaneCat apiRef={cat} />
      </div>
    </div>
  )
}
