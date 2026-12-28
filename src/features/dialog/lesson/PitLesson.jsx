import { useEffect, useMemo, useRef, useState } from 'react'
import { ChevronLeft } from 'lucide-react'
import WordLaneCat from '../../player/modules/rotate-phone/WordLaneCat.jsx'
import { voskRuntime } from '../../../shared/lib/vosk/voskRuntime.js'
import LessonPills from './LessonPills.jsx'
import LessonTop from './LessonTop.jsx'
import KeyText from './KeyText.jsx'
import LessonTrDock from './LessonTrDock.jsx'
import { useTrDockY } from './useTrDockY.js'
import { useEarWaves } from './useEarWaves.js'
import { planMarks, markRange } from './markPlan.js'
import { pillTap, pillGo, pillWin } from '../ui/bellSound.js'
import { soundOn, dialogSound } from '../ui/dialogSound.js'
import { lessonBeats } from './lessonScript.js'
import { createLessonRun, RESUME_ICON } from './lessonRun.js'
import { createLessonVoice } from './lessonVoice.js'
import { createLessonHear } from './lessonHear.js'
import { trIsOpen, trSet } from './lessonTranslate.js'
import { haptic } from '../../../shared/lib/haptics.js'
import { pLog } from '../../../shared/lib/debug.js'
import SendLogButton from '../../../shared/ui/SendLogButton.jsx'
import { sendLogs } from '../../../shared/lib/logUpload.js'
import { startLagWatch } from '../ui/dialogLag.js'
import { llog, llogReset, lessonJournal, stateDiff, watchBelt, watchAnims } from './lessonLog.js'
import '../../../styles/dialog-lesson.css'

// Репетиция с Питом перед кафе (владелец 2026-12-09): экран в стиле игры «Встряхни память» (тёмный фон, лента с нитями, пилюли-капсулы, Пит внизу), но это не игра на скорость,
// а личный урок: Пит проходит разговор по шагам (lessonRun.js). Сверху — фраза кафе, печатается в такт его голосу, под ней перевод; пилюли-ответы (LessonPills.jsx) приезжают по ленте СНИЗУ и встают в центре; прошлые
// стоят до следующего шага и уезжают вверх ОДНОВРЕМЕННО с приездом новых — одна лента (st.belt растёт на каждый ход ленты: по нему перезапускаются анимации). Ход ученика: касание пилюли — она белая и «заряжается», пока Пит говорит «попробуй сказать» + фразу; потом включается микрофон (значок в пилюле, пульс, подпись «говори») —
// сказанные слова закрашиваются; засчитано — цветная галочка и кольца наружу. Субтитров над Питом нет (текст — только у неозвученной реплики). Точки шагов: половина — первый проход, целая — второй.
// ready — промис «звук запущен» (dialogSound.begin в касании по карточке). onDone({ done, picks, cafe? }) — пройдено (cafe — на развилке после первого прохода выбрано «Сразу в кафе»); onClose({ part }) — вышли стрелкой (part — доля пройденных шагов).
// Слух: модель Vosk грузится дольше нескольких секунд — это НЕ «слуха нет» (так ответ засчитывался сразу по касанию); касаниями урок идёт, только если модели нет совсем или микрофон отказал.
const VOSK_WAIT_MS = 2500
const NO_WORDS = []
const VOICE_RMS = 0.012 // такой кусок звука — ученик говорит: простой не считается
const PIT_DELAY_MS = 120, PIT_JUMP_MS = 650 // Пит выскакивает из-за нижнего края: пауза после того, как репетиция стала видна, и длительность прыжка (plsnCatUp в dialog-lesson.css)
const PIT_DIVE_MS = 500 // репетиция пройдена: Пит ныряет за нижний край (plsnCatDive), и только потом переход в кафе
// admin — кнопка 📤: журнал репетиции (lessonLog.js: ходы ленты, анимации, кадры) в GitHub; dialogId — для пометки замечания.
export default function PitLesson({ lesson, weakWords = NO_WORDS, voice, srcOf = null, ready = null, admin = false, dialogId = '', resume = null, shown = true, onDone, onClose, onStep = null }) { // onStep({ step, picks, tr }) — засчитан шаг (чекпойнт финала)
  const [st, setSt] = useState(null)
  const [trOpen, setTrOpen] = useState(() => { if (resume?.tr?.mode === 'icon') trSet(resume.tr.open); else if (resume?.tr || (resume?.step ?? 0) < RESUME_ICON) trSet(true); return trIsOpen() }) // перевод: открыт/закрыт на всю сессию приложения (lessonTranslate.js); с начала репетиции открыт — первые переводы показаны, потом Пит его скрывает
  const toggleTr = () => { const v = !trIsOpen(); trSet(v); setTrOpen(v); llog('ui', `перевод ${v ? 'открыт' : 'закрыт'}`); runRef.current?.touch() }
  const cat = useRef(null), wayRef = useRef(''), runRef = useRef(null), rootRef = useRef(null), prev = useRef(null), hearRef = useRef(null), gate = useRef(null) // gate — пауза на время окна комментария: { p, go }
  const [up, setUp] = useState(false) // Пит уже выскочил: до shown (переход из чата ещё на экране) он стоит ниже экрана
  const [jump] = useState(() => { let go = null; const p = new Promise(r => { go = r }); return { p, go } }) // прыжок кончился — можно говорить
  useEffect(() => { if (!shown || up) return undefined; const t = setTimeout(() => setUp(true), PIT_DELAY_MS); return () => clearTimeout(t) }, [shown, up])
  useEffect(() => { if (!up) return undefined; const t = setTimeout(jump.go, PIT_JUMP_MS); return () => clearTimeout(t) }, [up, jump])
  const [dive, setDive] = useState(false) // репетиция пройдена — Пит ныряет вниз
  const [earOn, setEarOn] = useState(false) // микрофон слушает пилюлю — крутим кольца
  const pushLevel = useEarWaves(rootRef, earOn)
  const beats = useMemo(() => lessonBeats(lesson), [lesson])
  const marks = useMemo(() => planMarks(lesson, { weak: weakWords }), [lesson, weakWords]) // выделенное слово каждой фразы и пилюли — план на всю репетицию (markPlan.js); weakWords — слова «Моей памяти», ещё не окрепшие
  const live = useRef({ voice, srcOf, onDone, resume, onStep })
  useEffect(() => { live.current = { voice, srcOf, onDone, resume, onStep } })
  useEffect(() => {
    let dead = false
    const release = voskRuntime.acquire('lesson')
    const speech = createLessonVoice({
      voice: live.current.voice, srcOf: u => live.current.srcOf?.(u), onWay: (way, src) => { if (way !== wayRef.current) { wayRef.current = way; llog('sound', `голос: ${way === 'buffer' ? 'буфер' : way === 'slow' ? 'свой <audio>' : 'общий <audio>'}, ${soundOn('clean') ? 'без обработки' : 'цепочка игры'}, файл ${String(src).startsWith('blob:') ? 'прогрет' : 'по сети'}`) } },
      onDiag: line => llog('mouth', line), // итог рта реплики: шаг часов звука и сдвиг рта к громкости (scene/v2/mouthDiag.js)
      onMouth: (lv, code = null) => { const c = cat.current; if (!c) return; if (lv == null) { c.mouth(0); c.talking(false); c.look.lineEnd() } else { c.talking(true); c.mouth(lv, code) } }, // code — округлая форма по буквам (lessonVoice.js)
    })
    llogReset({ dialog: dialogId, steps: lesson.steps?.length ?? 0, beats: beats.length, screen: `${globalThis.innerWidth}x${globalThis.innerHeight}`, dpr: globalThis.devicePixelRatio })
    const unAnims = watchAnims(rootRef.current)
    const unLag = startLagWatch({ log: llog, what: () => { const p = prev.current; return p ? `belt ${p.belt} ${p.lane} ${p.phase}` : '' } })
    const warm = text => { try { const h = speech.hitOf(text); if (h) dialogSound.wait?.(live.current.srcOf?.(h.url) ?? h.url, 1)?.catch?.(() => null) } catch { /* прогрев не обязателен */ } }
    const voiced = { ...speech, warm, say: async (text, o) => { if (gate.current) { await gate.current.p; if (dead) return false } llog('say', `▶ ${String(text).slice(0, 60)}`); const r = await speech.say(text, o); llog('say', `■ ${String(text).slice(0, 24)}`); return r } }
    let run = null, diveTimer = 0
    const hear = createLessonHear({ onWord: (i, d) => run?.heard.word(i, d), onPhrase: i => run?.heard.phrase(i), onStray: (i, whole) => run?.heard.stray(i, whole), onLevel: rms => { pushLevel.current(rms); if (rms >= VOICE_RMS) run?.heard.voice() }, onOff: why => { pLog(`[lesson] слух выключен: ${why}`); run?.heard.off() } })
    run = createLessonRun({ beats, noTap: lesson.noTap, tries: lesson.tries, resume: live.current.resume, idle: lesson.idle, hideTr: lesson.hideTr, tr: { isOpen: trIsOpen, hide: () => { trSet(false); setTrOpen(false); llog('ui', 'перевод скрыт Питом') } }, voice: voiced, hear, show: s => { if (dead) return; const d = stateDiff(prev.current, s); if (Object.keys(d).length) llog('st', d); prev.current = s; setSt(s); if (d.dots) live.current.onStep?.({ step: s.dots.filter(x => x === 2).length, picks: run?.picks() ?? {}, tr: { mode: s.trMode === 'icon' || s.trMode === 'morph' ? 'icon' : 'none', open: trIsOpen() } }); setEarOn(s.phase === 'you' && s.pills.some(p => p.s === 'lit ear')) } })
    runRef.current = run; hearRef.current = hear
    // Пит начинает говорить сразу, как запущен звук (владелец 2026-12-10: «долго молчит на старте») — слух проверяется рядом и урок не держит
    voskRuntime.whenSettled(VOSK_WAIT_MS).catch(() => null).then(vosk => {
      if (dead) return
      pLog(`[lesson] слух: ${vosk ? (vosk.ok ? 'готов' : `${vosk.reason} — ${vosk.text ?? ''}`) : 'нет ответа'}`)
      if (vosk && vosk.ok === false && vosk.reason !== 'timeout') run.heard.off() // модели слуха нет совсем: касания (не успела прогреться — слушатель дождётся её сам)
    })
    Promise.all([Promise.resolve(ready).catch(() => null), jump.p]).then(() => (dead ? null : run.start())).then(res => {
      if (dead || !res?.done) return
      if (globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches) { live.current.onDone?.(res); return }
      setDive(true); llog('ui', 'репетиция пройдена — Пит ныряет')
      diveTimer = setTimeout(() => live.current.onDone?.(res), PIT_DIVE_MS)
    })
    return () => { dead = true; clearTimeout(diveTimer); gate.current?.go(); gate.current = null; run.stop(); release(); unAnims(); unLag(); runRef.current = null }
  }, [beats, lesson.noTap, lesson.tries, lesson.idle, lesson.hideTr, lesson.steps, ready, dialogId, jump, pushLevel])
  const dockY = useTrDockY(rootRef, `${st?.top?.text}|${!!st?.top?.ruAll}`) // кружок перевода — напротив строки перевода текущей фразы
  const beltN = st?.belt ?? 0
  useEffect(() => (beltN ? watchBelt(rootRef.current, beltN) : undefined), [beltN]) // ход ленты: кадры и расхождение анимаций — в журнал
  const won = !st?.fork && st?.pills.some(p => p.s === 'done') ? `${st.at}-${st.quick ? 'q' : 's'}` : ''
  useEffect(() => { if (!won) return; cat.current?.react('love', 1300, true); pillWin(); haptic(25) }, [won]) // фраза засчитана: Пит рад, звук и отдача
  const you = st?.phase === 'you', ear = you && st.pills.some(p => p.s === 'lit ear'), earAt = ear ? st.picked : -1
  useEffect(() => { if (earAt >= 0) { haptic(18); pillGo() } }, [earAt]) // микрофон включился: пора говорить
  const close = () => { // onClose — сразу, в самом касании (там микрофон и звуки чата); если экран после него ещё на месте — урок замолкает и Пит ныряет
    onClose?.({ part: st ? st.dots.filter(Boolean).length / Math.max(1, st.of) : 0, step: st ? st.dots.filter(d => d === 2).length : 0, picks: runRef.current?.picks() ?? {}, tr: { mode: st?.trMode === 'icon' || st?.trMode === 'morph' ? 'icon' : 'none', open: trIsOpen() } }) // step, picks и tr (кнопка перевода) — чтобы «Продолжить репетицию» шла с этого шага и в том же виде
    runRef.current?.stop(); if (up) setDive(true)
  }
  return (
    <div className="wl plsn" ref={rootRef} data-lane={st?.lane ?? 'none'} data-quick={st?.quick ? '' : undefined} data-dim={st?.dim ? '' : undefined} data-pit={dive ? 'dive' : up ? 'up' : 'down'} data-testid="pit-lesson">
      <div className="wlStage">
        <div className="plsnEdges" aria-hidden="true" />
        <div className="plsnThreads" key={st?.belt ?? 0} data-move={st?.belt ? '' : undefined} aria-hidden="true" />
        <div className="plsnLeft" style={{ '--cut': `${st && st.trMode !== 'none' ? (dockY ?? 100) + 20 : 0}px` }} aria-hidden="true"><div className="plsnEdgesL" /><div className="plsnThreadsL" key={st?.belt ?? 0} data-move={st?.belt ? '' : undefined} /></div>
        <button type="button" className="plsnBack" onClick={close} aria-label="Назад" data-testid="lesson-back"><ChevronLeft size={18} /></button>
        {admin && <SendLogButton className="plsnLogBtn" label="📤" title="Журнал репетиции в GitHub" prefill={`[финал ${dialogId}, репетиция]`} send={(comment, opts) => sendLogs({ comment, ...opts, journal: lessonJournal() })} onOpen={() => { llog('ui', 'открыт попап отправки журнала — репетиция на паузе, слух остановлен'); dialogSound.hush(true); hearRef.current?.hold(true); if (!gate.current) { let go = null; const pr = new Promise(r => { go = r }); gate.current = { p: pr, go } } }} onClose={() => { llog('ui', 'попап журнала закрыт — звук игры перезапущен'); Promise.resolve(dialogSound.reopen('комментарий к логам (репетиция)')).catch(() => null).then(() => { hearRef.current?.hold(false); gate.current?.go(); gate.current = null }) }} />}
        {st && <div className="plsnDots" aria-hidden="true">{Array.from({ length: st.of }, (_, i) => <i key={i} data-v={st.dots[i] || undefined} data-at={i === st.at - 1 ? '' : undefined} />)}</div>}
        {st?.oldTop && <LessonTop key={`ot${st.topBelt}`} top={st.oldTop} marks={marks} old trOpen={trOpen} />}
        <LessonTop key={`t${st?.topBelt ?? 0}`} top={st?.top} marks={marks} enter={!!st?.topBelt} trOpen={trOpen} />
        <LessonTrDock y={dockY} mode={st?.trMode ?? 'none'} open={trOpen} idle={!st?.top?.ruAll || !!st?.top?.hidden} pulse={!!st?.nudge} blink={!!st?.blink} onToggle={toggleTr} />
        {!!st?.old.length && <LessonPills key={`o${st.belt}`} pills={st.old} old stepKey="old" marks={marks} trOpen={trOpen} />}
        {st && <LessonPills key={`p${st.belt}`} pills={st.pills} you={you} ear={ear} picked={st.picked} tapOnly={st.tapOnly || st.fork} quick={st.quick} stepKey={`${st.at}-${st.fork ? 'f' : st.quick ? 'q' : 's'}`} marks={marks} trOpen={trOpen} onTap={(i, listen) => { if (!runRef.current?.tap(i, listen)) return; haptic(12); if (!st.quick || listen || st.tapOnly) pillTap() }} />}
        {st?.sub && <p className="plsnSub" data-testid="lesson-sub"><KeyText text={st.sub} mark={lesson.phrases?.find(x => markRange(st.sub, x))} /></p>}
        <button type="button" className="plsnSkip" onClick={() => runRef.current?.skip()} aria-label="Пропустить реплику Пита" data-testid="lesson-skip" />
        <WordLaneCat apiRef={cat} />
      </div>
    </div>
  )
}
