import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Keyboard, Mic } from 'lucide-react'
import BackButton from '../../../shared/ui/BackButton.jsx'
import DialogMia from './DialogMia.jsx'
import DialogListener from './DialogListener.jsx'
import PitTask from './PitTask.jsx'
import PitToasts from './PitToasts.jsx'
import DialogTrButton from './DialogTrButton.jsx'
import DialogVisual from './DialogVisual.jsx'
import DialogLights from './DialogLights.jsx'
import AdminAnswers from './AdminAnswers.jsx'
import DialogBackdrop from './DialogBackdrop.jsx'
import DialogCounter from './DialogCounter.jsx'
import { pizzaReady } from './pizzaReady.js'
import { useLeavingLine } from './leavingLine.js'
import { useTakePizza } from './pizzaTake.js'
import { backToChatAudio } from './chatAudioBack.js'
import { ringBell } from './bellSound.js'
import { dialogSound } from './dialogSound.js'
import DialogSettings, { readTrLine } from './DialogSettings.jsx'
import SendLogButton from '../../../shared/ui/SendLogButton.jsx'
import { sendLogs } from '../../../shared/lib/logUpload.js'
import { useDialogRun } from './useDialogRun.js'
import { useSceneFit, KB_EXTRA } from './useSceneFit.js'
import { useIdleHint, idleMs } from './useIdleHint.js'
import { dlog, dlogReset, dialogJournal } from './dialogLog.js'
import { startLagWatch, sceneWhat } from './dialogLag.js'
import { turnOf } from '../engine/dialogDirector.js'
import { nudgeOptions, BRANCH_MAX } from '../engine/dialogNudge.js'
import { isParts } from '../engine/dialogParts.js'
import { briefSteps } from '../engine/dialogBrief.js'
import { boughtOf } from '../engine/dialogBought.js'
import { fixHomophones, capFirst } from './dialogHeardFix.js'
import { glossOf } from '../engine/dialogGloss.js'
import { withVoice } from '../dialogVoice.js'
import '../../../styles/dialog-screen.css'
import '../../../styles/dialog-pit.css'
import '../../../styles/dialog-panel.css'

// Экран финала-диалога: сцена с Мией на весь экран (Мия за барной стойкой: над стойкой её голова и ошейник, глаза — на оси экрана, useSceneFit); слева сверху «назад» (общая кнопка приложения, как в гонке «Встряхни память»),
// под ней — мелкие кнопки админа (лог, «что сказать»: ничего не сдвигают), звёзды; справа сверху — аватар Пита и его просьба (PitTask: подсказок и чата в сцене нет). Снизу панель ПОВЕРХ сцены: микрофон,
// слева круглая кнопка-иконка «Ответить текстом» (клавиатура; в режиме ввода — микрофон «назад к голосу»), справа — «Перевод» (владелец 2026-12-21: поменяли местами) (кнопки «Ещё раз» нет с v3.3.484: повтор просят голосом — «Sorry?», Пит напоминает об этом после долгого молчания). Панель низкая: круг-микрофон наполовину за нижним краем экрана, кнопки мелкие по бокам внизу; выезжает один раз и остаётся навсегда.
// ПОМОЩЬ: тап по слову Мии (и в истории её прошлых реплик — открывается кнопкой на панели; клавиатура / «назад к микрофону» — слева (в режиме ввода — слева от пробела), перевод — справа) — перевод пишет Пит пузырём у аватара; варианты ответа встают столбиком слева от Мии после молчания IDLE_MS, заминки или тапа по Питу — два, без перевода (она выходит из-под стойки сразу правее оси экрана); сообщения Пита (перевод, «нажми на слово») всплывают пузырями слева от его аватара, через несколько
// секунд гаснут (и при ответе), остаются в его чате. Подсказка приходит после заминки ИЛИ после IDLE_MS молчания без попытки (useIdleHint). Чат Пита сам открывается только на помощь по просьбе.
// «Назад» работает всегда: свой слой над всем (z-index выше попапов), попап микрофона её тап не глушит (data-popup-pass), Escape, лог нажатия (и что лежит поверх, если не прошло).
// dialog — JSON pit-dialog; srcOf — прогретая озвучка (useVoiceWarm); onDone(summary, log) — диалог закончен; admin — кнопки админа (лог, «что сказать»).
const BACK_MS = 1250 // возврат Мии из-под стойки: подъём 0,23 + 0,585 с, облачко — с 70 % подъёма (0,64 + 0,5 с), и запас
const POKE_TEXT = 'скажи это Мии вслух', POKE_TYPE = 'напечатай ей ответ'

export default function DialogScreen({ dialog, seed = 0, admin = false, srcOf = null, onDone, onClose }) {
  const run = useDialogRun(dialog, { seed })
  const { phase, line, summary } = run
  const rootRef = useRef(null)
  const panelRef = useRef(null)
  const [typing, setTyping] = useState(false) // режим «ответить текстом»: панель вырастает под клавиатуру приложения (DialogKeys) и остаётся такой, пока ученик сам не вернётся к микрофону (владелец 2026-12-17)
  useSceneFit(rootRef, panelRef, typing ? KB_EXTRA : 0) // панель выросла — сцена поднимается; // сдвиг и масштаб сцены по размерам экрана и панели: голова и ошейник Мии над панелью
  const logged = useRef(0)
  const npcLine = useMemo(() => withVoice(run.npc, dialog.voice), [run.npc, dialog.voice]) // озвучка Мии из dialog.voice (по тексту реплики); нет озвучки — голос системы
  const [sheet, setSheet] = useState(false) // просьба Пита открыта тапом по его аватару; ответ ученика её прячет
  const [logOpen, setLogOpen] = useState(false) // открыто окно комментария к логам (диктовка iPhone): микрофон сцены не включается сам и Мия не убегает
  const [micKey, setMicKey] = useState(0) // растёт, когда запись выключили повторным тапом: слушатель пересоздаётся (микрофон гаснет, ответа нет)
  const [hello, setHello] = useState(true) // просьба Пита в начале сцены: висит несколько секунд под его аватаром, до первого ответа
  const [notes, setNotes] = useState([]) // переводы слов и реплик Мии (тап по слову): всплывают у аватара Пита и гаснут (PitToasts). Подсказок Пита в сцене нет (владелец 2026-12-11)
  const [pitMsg, setPitMsg] = useState(false) // сообщения Пита на экране — окно «Просьба» уступает им место
  const [taskSeen, setTaskSeen] = useState(0) // растёт, когда окно просьбы показалось — сообщения Пита гаснут
  const calm = useCallback(() => { setSheet(false); setHello(false) }, []) // пришло сообщение Пита: окно просьбы, открытое рукой или в начале сцены, закрывается
  const note = useCallback(text => { calm(); setNotes(list => (list.at(-1)?.text === text ? list : [...list, { id: `${list.length}`, text }])) }, [calm]) // тап подряд по тому же слову — не дублируем
  const poke = useCallback(() => { calm(); dlog('ui', `тап по подсказке — Пит: ${typing ? 'напечатай' : 'скажи вслух'}`); setNotes(list => [...list, { id: `${list.length}`, text: typing ? POKE_TYPE : POKE_TEXT }]) }, [typing, calm]) // подсказка — не кнопка: Пит объясняет, что делать (владелец 2026-12-18)
  const answers = useMemo(() => run.log.filter(l => l.who === 'you' && l.kind !== 'help' && l.kind !== 'repeat' && !(l.kind === 'side' && l.intent === 'help')).length, [run.log]) // настоящие ответы (не просьбы о помощи)
  useEffect(() => { setSheet(false); if (answers > 0) setHello(false) }, [answers]) // eslint-disable-line react-hooks/set-state-in-effect
  const coachAt = phase === 'speaking' && line?.who === 'coach' ? run.idx : -1, lineDone = run.lineDone
  useEffect(() => { if (coachAt >= 0) lineDone(coachAt) }, [coachAt, lineDone]) // реплики Пита из режиссёра (старые подсказки) в сцене не показываются: очередь идёт дальше
  const task = isParts(dialog) && dialog.scene?.brief?.ru ? dialog.scene.brief.ru : null // режим частей: просьба Пита — плашкой сверху в начале сцены (пару секунд), потом прячется в аватар; в его окне закреплена
  const hasPizza = pizzaReady(dialog.turns, run.turnId, phase === 'done')
  const finished = !!summary, summaryRef = useRef(null), logRef = useRef(null)
  useEffect(() => { summaryRef.current = summary; logRef.current = run.log })
  // Диалог закончен: пицца уезжает к ученику, пункт «Забери пиццу» отмечается, и только через паузу (pizzaTake.js) итог уходит наружу — ученик успевает увидеть и коробку, и галочку
  const { asking, taking, taken, take } = useTakePizza({ done: finished, hasPizza, onFinish: useCallback(() => { dlog('done', summaryRef.current); onDone?.(summaryRef.current, logRef.current) }, [onDone]),
    onTake: useCallback(byTap => { dlog('ui', `пицца: ${byTap ? 'взята тапом' : 'ушла сама'} — микрофон закрыт${byTap ? ', звуки чата созданы в касании' : ''}`); backToChatAudio('кафе пройдено', { byTap }) }, []) })
  const steps = useMemo(() => (task ? briefSteps(dialog, run.got, run.turnId, phase === 'done', taken) : null), [task, dialog, run.got, run.turnId, phase, taken]) // просьба по шагам: галочки по принятым ответам
  const bought = useMemo(() => boughtOf(dialog, run.got), [dialog, run.got]) // покупки сверх просьбы Пита — на стойку
  const [goneAt, setGoneAt] = useState(-1) // реплика Мии, на которую ученик так и не ответил (автозапись прошла в тишине, микрофон погас): Мия убегает за край, пока микрофон не включат снова
  const [rung, setRung] = useState(false) // звонок на стойке нажат: до него кафе пустое, Мия под стойкой (владелец 2026-12-04)
  // Тап по звонку — жест: в нём запускается звук игры «Встряхни память» (dialogSound.js), звонок звучит сразу, Мия выходит, когда звук готов
  const voiceSrcs = useCallback(() => [...new Set(Object.values(dialog.voice ?? {}).map(v => v?.url).filter(Boolean))].map(u => srcOf?.(u)).filter(Boolean), [dialog.voice, srcOf])
  const [outAt, setOutAt] = useState(0)
  const [sound, setSound] = useState(false) // звук игры ответил на запуск: до этого Мия стоит молча
  const repeatRef = useRef(null); useEffect(() => { repeatRef.current = run.repeat })
  const [back, setBack] = useState(0) // Мия возвращается из-под стойки: на BACK_MS корень помечен data-back (подъём кота анимацией), облачко прошлой реплики не показывается
  const goneRef = useRef(false), backTimer = useRef(0), backN = useRef(0)
  const ungone = useCallback(() => {
    if (goneRef.current) { backN.current += 1; setBack(backN.current); clearTimeout(backTimer.current); backTimer.current = setTimeout(() => setBack(0), BACK_MS) }
    setGoneAt(-1)
  }, [])
  useEffect(() => () => clearTimeout(backTimer.current), [])
  const ring = useCallback(() => {
    ringBell() // звонок звучит сразу, в самом тапе — до запуска звука игры (владелец 2026-12-10)
    if (rung) { dlog('ui', 'звонок — Мия возвращается и повторяет реплику'); ungone(); repeatRef.current?.(); return } // владелец 2026-12-18: вернулась по звонку — повторяет последнюю фразу
    setHello(false)
    const ready = dialogSound.begin({ srcs: voiceSrcs() })
    dlog('ui', 'звонок на стойке — Мия выходит')
    setRung(true); setOutAt(performance.now()) // Мия выскакивает сразу, по самому тапу (журнал владельца 2026-12-10: запуск звука шёл 2,6 с, звонок «не срабатывал» — тапали второй раз); говорит — когда звук готов
    ready.then(() => setSound(true))
  }, [voiceSrcs, rung, ungone])
  useEffect(() => { dialogSound.warm(voiceSrcs()) }, [voiceSrcs])
  useEffect(() => startLagWatch({ what: () => sceneWhat(rootRef.current) }), []) // журнал лагов: медленные кадры и замирания с тем, что было на экране (dialogLag.js)
  useEffect(() => () => dialogSound.end(), [])
  useEffect(() => { dlogReset({ id: dialog.id, seed, turns: dialog.turns.length, voiceLines: Object.keys(dialog.voice ?? {}).length }) }, [dialog, seed])
  useEffect(() => {
    for (const l of run.log.slice(logged.current)) dlog(l.who === 'you' ? 'you' : 'say', { who: l.who, kind: l.kind, text: l.text, ...(l.intent ? { intent: l.intent } : {}) })
    logged.current = run.log.length
  }, [run.log])
  useEffect(() => { dlog('phase', { phase, turn: run.turnId, lights: run.lights.used }) }, [phase, run.turnId, run.lights.used])
  useEffect(() => {
    if (!onClose) return undefined
    const onKey = e => { if (e.key === 'Escape') { dlog('ui', 'закрыто клавишей Escape'); onClose() } }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  const listening = phase === 'listening'
  const [trLine, setTrLine] = useState(readTrLine) // настройка: тап по слову даёт перевод всей фразы
  const [autoAt, setAutoAt] = useState(-1) // реплика Мии, после которой микрофон уже включался сам: один автозапуск на реплику
  const onAuto = useCallback(() => setAutoAt(run.npcKey), [run.npcKey])
  const micOff = useCallback(() => setMicKey(k => k + 1), [])
  const onIgnore = useCallback(() => { dlog('ui', 'молчание, микрофон погас — Мия убегает'); setGoneAt(run.npcKey) }, [run.npcKey])
  const onMicStart = ungone
  const round = `${run.attempt}-${run.npcKey}`
  const [trAt, setTrAt] = useState('') // перевод открыт кнопкой на панели — только до новой реплики Мии или попытки (владелец 2026-12-18: «не запоминать»); виден и в облачке Мии, и в подсказках
  const trShow = trAt === round
  const bub = useLeavingLine(run.npcKey, run.npc, trAt) // перевод облачка и уходящее облачко — прошлая реплика Мии в том же виде, в каком стояла (leavingLine.js)
  const toggleTr = () => { dlog('ui', `перевод: ${trShow ? 'скрыт' : 'показан'}`); setTrAt(trShow ? '' : round); if (!trShow) ungone() } // убежавшая Мия возвращается
  const turn = turnOf(dialog, run.turnId)
  const mia = !rung ? 'away' : listening && goneAt === run.npcKey && !typing && !logOpen ? 'gone' : undefined // Мии нет (до звонка — под стойкой; убежала — за правым краем): звонок зовёт её
  useEffect(() => { goneRef.current = mia === 'gone' })
  const [panelUp, setPanelUp] = useState(false) // панель выезжает ОДИН раз — на первом ходу ученика — и остаётся до конца сцены (пока говорит Мия, круг в ней просто заблокирован: listening)
  if (listening && !panelUp) setPanelUp(true)
  // Опоры хода — варианты ответа столбиком слева от Мии (DialogVisual): включаются после заминки, долгого молчания или тапа по Питу (run.nudged); до этого слева пусто — ученик пробует сам
  const parts = isParts(dialog)
  const options = useMemo(() => {
    const all = run.nudged && turn ? nudgeOptions(turn, parts, dialog.lesson)?.items ?? null : null
    const fresh = all && run.said?.length ? all.filter(o => !run.said.some(f => o.text.toLowerCase().includes(f))) : all // уже сказанную причину Мия второй раз не примет — среди вариантов её нет
    const kept = fresh?.some(o => !o.stem) ? fresh : all // остались бы одни «I'm trying to…» без веток — показываем всё
    return kept ? [...kept.filter(o => !o.branch && !o.agree), ...kept.filter(o => o.branch).slice(0, BRANCH_MAX), ...kept.filter(o => o.agree)] : kept
  }, [run.nudged, run.said, turn, parts, dialog.lesson])
  const hints = useMemo(() => (turn ? nudgeOptions(turn, parts, dialog.lesson)?.items?.map(o => o.full ?? o.text) ?? null : null), [turn, parts, dialog.lesson]) // буквы всех подсказок хода горят на клавиатуре ответа текстом
  const side = panelUp && !finished && !!(options?.length || (turn?.visual?.items?.length && (!parts || run.nudged)))
  useEffect(() => { if (options?.length && turn) dlog('ui', `опоры хода «${turn.id}»: ${options.map(o => o.text).join(' | ')}`) }, [options]) // eslint-disable-line react-hooks/exhaustive-deps
  // Долгое молчание без попытки: на первом ходу Пит сначала говорит, что слово можно нажать (перевод), потом — варианты; на остальных сразу варианты
  const busy = useRef(false)
  const [kept, setKept] = useState('') // сказанное учеником остаётся на панели, пока Мия «думает» (владелец 2026-12-10: «мгновенно исчезает текст»), и гаснет само (CSS)
  const heardFn = run.heard
  const onHeard = useCallback(t => { const said = fixHomophones(t, hints); setKept(capFirst(said)); heardFn(said) }, [heardFn, hints]) // «high» вместо «hi» — показываем и засчитываем сказанное (dialogHeardFix.js)
  const onBusy = useCallback(b => { busy.current = b }, [])
  useIdleHint({ listening, key: `${run.turnId}-${run.attempt}-${run.npcKey}`, busyRef: busy, steps: [[idleMs(run.turnId === dialog.start), run.hint]] }) // долгое молчание без попытки — варианты ответа
  // Тап по слову Мии (в облачке) — Пит пишет перевод пузырём у своего аватара, он же остаётся в его чате (словарик dialog.gloss; владелец 2026-12-03).
  // Берётся БЛИЖАЙШЕЕ к пальцу слово; слова нет в словарике, тап по облачку мимо слов или включён режим «вся фраза» (настройки ⚙) — перевод реплики целиком. Бесплатно.
  // Облачко лежит под слоем сцены — попадание считаем по рамкам.
  const translate = e => {
    const root = rootRef.current, box = root?.querySelector('.dlgBubble')?.getBoundingClientRect()
    if (!box) return
    const far = r => Math.hypot(Math.max(r.left - e.clientX, 0, e.clientX - r.right), Math.max(r.top - e.clientY, 0, e.clientY - r.bottom))
    const tok = [...root.querySelectorAll('.dlgScene .dlgTok')].map(el => ({ el, d: far(el.getBoundingClientRect()) })).sort((x, y) => x.d - y.d)[0]
    const inBubble = e.clientX >= box.left && e.clientX <= box.right && e.clientY >= box.top && e.clientY <= box.bottom
    if (!inBubble && !(tok && tok.d <= 14)) return
    const said = run.npc
    const whole = said?.ru ? `${said.text} — ${said.ru}` : ''
    const word = tok?.el.textContent?.trim().replace(/[.,!?]+$/, '') ?? '', ru = word && !trLine ? glossOf(dialog, word) : ''
    const text = ru ? `${word} — ${ru}` : whole
    if (!text) return
    dlog('ui', ru ? `тап по слову «${word}» — перевод от Пита` : 'тап по реплике Мии — перевод фразы от Пита')
    note(text)
  }
  const closeDown = e => {
    const r = e.currentTarget.getBoundingClientRect()
    const top = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)
    dlog('ui', `нажато «Назад»; поверх кнопки: ${top === e.currentTarget || e.currentTarget.contains(top) ? 'сама кнопка' : `${top?.tagName?.toLowerCase()}.${String(top?.className ?? '').slice(0, 40)}`}`)
  }
  const send = (comment, opts) => sendLogs({ comment, ...opts, journal: dialogJournal() })
  return (
    <div className="dlg" data-phase={phase} data-mia={mia} data-back={back ? (back % 2 ? 'a' : 'b') : undefined} ref={rootRef} onPointerDownCapture={dialogSound.gesture} onScroll={e => { if (e.currentTarget.scrollTop) e.currentTarget.scrollTop = 0 }}>
      <div className="dlgScene" onClick={translate}>
        <DialogBackdrop />
        {npcLine && <DialogMia key={run.npcKey} line={npcLine} at={run.npcAt} onEnded={run.lineDone} srcOf={srcOf} hold={!sound} outAt={outAt} paused={!rung} tr={bub.tr} ghost={mia || back ? null : bub.ghost} back={!!back} />}
      </div>
      <DialogCounter wait={!rung} call={mia === 'gone'} pizza={hasPizza} taking={taking} asking={asking} onTake={take} bought={bought} onRing={ring} />
      {onClose && <BackButton className="dlgClose" label="Выйти из сцены" data-popup-pass="" onPointerDown={closeDown} onClick={onClose} data-testid="dialog-close" />}
      <div className="dlgTop"><DialogLights stars={run.stars} /></div>
      {admin && (
        <div className="dlgAdmin">
          <SendLogButton className="dlgLogBtn" label="📤" title="Лог сцены в GitHub" prefill={`[финал ${dialog.id ?? ''}, сцена]`} send={send} onOpen={() => { dlog('ui', 'открыт попап отправки лога'); dialogSound.hush(true); setLogOpen(true); micOff() }} onClose={() => { dlog('ui', 'попап лога закрыт — звук игры перезапущен'); setLogOpen(false); dialogSound.reopen(); micOff() }} data-testid="dialog-send-log" />
          <DialogSettings trLine={trLine} onTrLine={setTrLine} />
          <AdminAnswers turn={turn} />
        </div>
      )}
      <DialogVisual visual={turn?.visual ?? null} options={options} visible={side} round={round} trOn={trShow} onPoke={poke} />
      <PitToasts notes={notes} hideKey={`${answers}-${taskSeen}`} onLive={setPitMsg} />
      <PitTask task={task} steps={steps} up={hello} open={sheet} hold={pitMsg} onShow={() => setTaskSeen(n => n + 1)} onToggle={() => { dlog('ui', `просьба Пита: ${sheet || hello ? 'скрыта' : 'показана'}`); setSheet(!(sheet || hello)); setHello(false) }} />
      <div className={`dlgPanel${panelUp ? ' is-up' : ''}${typing ? ' is-type' : ''}`} ref={panelRef} aria-hidden={!panelUp} inert={!listening || undefined}>
        {turn && <DialogListener key={`${run.attempt}-${micKey}`} turn={turn} hints={hints} listening={listening && !logOpen} typing={typing} onHeard={onHeard} onBusy={onBusy} onCancel={micOff} onIgnore={onIgnore} onStart={onMicStart} auto={autoAt !== run.npcKey} onAuto={onAuto} />}
        {kept && !listening && !typing && <p className="dlgHeard dlgHeard--kept" key={answers} aria-hidden="true">{kept}</p>}
        <div className="dlgActions">
          <button type="button" className="dlgBtn dlgBtn--type" data-popup-pass="" onClick={() => { dlog('ui', `ввод текстом: ${typing ? 'выкл' : 'вкл'}`); setTyping(t => !t) }} disabled={!listening} aria-pressed={typing} aria-label={typing ? 'Микрофон' : 'Ответить текстом'} title={typing ? 'Микрофон' : 'Ответить текстом'} data-testid="dialog-type-toggle">
            {typing ? <Mic size={20} aria-hidden="true" /> : <Keyboard size={20} aria-hidden="true" />}
          </button>
          <DialogTrButton on={trShow} armed={listening && side && !trShow && !!options?.some(o => o.tr && o.tr !== o.ru)} onClick={toggleTr} />
        </div>
      </div>
    </div>
  )
}
