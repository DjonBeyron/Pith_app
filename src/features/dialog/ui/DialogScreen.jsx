import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Turtle } from 'lucide-react'
import BackButton from '../../../shared/ui/BackButton.jsx'
import DialogMia from './DialogMia.jsx'
import DialogListener from './DialogListener.jsx'
import { pitHello, pitPoke, PIT_WORD_TIP } from '../dialogDefaults.js'
import PitSheet from './PitSheet.jsx'
import PitToasts from './PitToasts.jsx'
import DialogVisual from './DialogVisual.jsx'
import DialogLights from './DialogLights.jsx'
import AdminAnswers from './AdminAnswers.jsx'
import DialogBackdrop from './DialogBackdrop.jsx'
import DialogCounter from './DialogCounter.jsx'
import { ringBell } from './bellSound.js'
import { dialogSound } from './dialogSound.js'
import DialogSettings, { readTrLine } from './DialogSettings.jsx'
import SendLogButton from '../../../shared/ui/SendLogButton.jsx'
import { sendLogs } from '../../../shared/lib/logUpload.js'
import { useDialogRun } from './useDialogRun.js'
import { useKeyboardInset } from './useKeyboardInset.js'
import { useSceneFit } from './useSceneFit.js'
import { useIdleHint, IDLE_MS } from './useIdleHint.js'
import { helpHistory } from './dialogRun.js'
import { dlog, dlogReset, dialogJournal } from './dialogLog.js'
import { turnOf } from '../engine/dialogDirector.js'
import { nudgeOptions } from '../engine/dialogNudge.js'
import { isParts } from '../engine/dialogParts.js'
import { readDrill, knownInDrill } from '../drill/dialogDrill.js'
import { glossOf } from '../engine/dialogGloss.js'
import { withVoice } from '../dialogVoice.js'
import '../../../styles/dialog-screen.css'
import '../../../styles/dialog-pit.css'
import '../../../styles/dialog-panel.css'

// Экран финала-диалога: сцена с Мией на весь экран (Мия за барной стойкой: над стойкой её голова и ошейник, глаза — на оси экрана, useSceneFit); слева сверху «назад» (общая кнопка приложения, как в гонке «Встряхни память»),
// под ней — мелкие кнопки админа (лог, «что сказать»: ничего не сдвигают), звёзды; справа сверху — аватар Пита (мини-чат с историей помощи). Снизу панель ПОВЕРХ сцены: микрофон,
// «Ещё раз» (Мия повторит медленнее) и «Ответить текстом». Панель уезжает вниз, только когда сцена идёт ДАЛЬШЕ (новый ход): внутри хода она остаётся на месте.
// ПОМОЩЬ: тап по слову Мии (и в истории её прошлых реплик — открывается кнопкой на облачке) — перевод пишет Пит пузырём у аватара; варианты ответа стоят столбиком слева от Мии (она отъезжает вправо); сообщения Пита (перевод, «нажми на слово») всплывают пузырями слева от его аватара, через несколько
// секунд гаснут (и при ответе), остаются в его чате. Подсказка приходит после заминки ИЛИ после IDLE_MS молчания без попытки (useIdleHint). Чат Пита сам открывается только на помощь по просьбе.
// «Назад» работает всегда: свой слой над всем (z-index выше попапов), попап микрофона её тап не глушит (data-popup-pass), Escape, лог нажатия (и что лежит поверх, если не прошло).
// dialog — JSON pit-dialog; srcOf — прогретая озвучка (useVoiceWarm); onDone(summary, log) — диалог закончен; admin — кнопки админа (лог, «что сказать»).
export default function DialogScreen({ dialog, seed = 0, admin = false, srcOf = null, onDone, onClose }) {
  const run = useDialogRun(dialog, { seed })
  const { phase, line, summary } = run
  const rootRef = useRef(null)
  const panelRef = useRef(null)
  useKeyboardInset(rootRef)
  useSceneFit(rootRef, panelRef) // сдвиг и масштаб сцены по размерам экрана и панели: голова и ошейник Мии над панелью
  const logged = useRef(0)
  const npcLine = useMemo(() => withVoice(run.npc, dialog.voice), [run.npc, dialog.voice]) // озвучка Мии из dialog.voice (по тексту реплики); нет озвучки — голос системы
  const [sheet, setSheet] = useState(false) // окно чата с Питом: открывается на помощь по просьбе (кнопкой или голосом) и по тапу на аватар, закрывается на ответе ученика
  const [typing, setTyping] = useState(false) // режим «ответить текстом»
  const [micKey, setMicKey] = useState(0) // растёт, когда запись выключили повторным тапом: слушатель пересоздаётся (микрофон гаснет, ответа нет)
  const [hello, setHello] = useState(true) // приветствие Пита у аватара: висит несколько секунд, до первого ответа / открытия чата / первой подсказки
  const [notes, setNotes] = useState([]) // сообщения Пита не из режиссёра (подсказки-варианты, «нажми на слово», «не тыкай пальцем»): всплывают у аватара и лежат в его чате; at — после какой записи истории
  const helps = useMemo(() => helpHistory(run.log), [run.log])
  const history = useMemo(() => { const out = []; for (let i = 0; i <= helps.length; i++) { for (const n of notes) if (n.at === i) out.push({ side: 'pit', text: n.text, kind: n.kind }); if (i < helps.length) out.push(helps[i]) } return out }, [helps, notes])
  // again — перевод слова: повторный тап показывает его снова (кроме тапа подряд по тому же слову)
  const note = useCallback((texts, kind, again = false) => { setHello(false); setNotes(list => { const at = helps.length, fresh = texts.filter(t => (again ? list.at(-1)?.text !== t : !list.some(n => n.at === at && n.text === t))); return fresh.length ? [...list, ...fresh.map((text, i) => ({ id: `${list.length + i}`, at, text, kind }))] : list }) }, [helps.length])
  useEffect(() => { if (helps.length > 0) setSheet(true) }, [helps.length]) // eslint-disable-line react-hooks/set-state-in-effect
  const answers = useMemo(() => run.log.filter(l => l.who === 'you' && l.kind !== 'help' && l.kind !== 'repeat' && !(l.kind === 'side' && l.intent === 'help')).length, [run.log]) // настоящие ответы (не просьбы о помощи)
  // Ответ ученика сворачивает чат Пита — кроме случая, когда Пит как раз ответил на этот ответ (образец после трёх неудач): тогда окно открыто, чтобы подсказку увидели
  useEffect(() => { const i = run.log.findLastIndex(l => l.who === 'you'); setSheet(i >= 0 && run.log.slice(i + 1).some(l => l.who === 'coach')); setTyping(false); if (answers > 0) setHello(false) }, [answers]) // eslint-disable-line react-hooks/set-state-in-effect, react-hooks/exhaustive-deps
  const task = isParts(dialog) && dialog.scene?.brief?.ru ? `Задание: ${dialog.scene.brief.ru}` : null // режим частей: Пит в начале сцены повторяет задание (оно же первое в его чате)
  const [rung, setRung] = useState(false) // звонок на стойке нажат: до него кафе пустое, Мия под стойкой (владелец 2026-12-04)
  // Тап по звонку — жест: в нём запускается звук игры «Встряхни память» (dialogSound.js), звонок звучит сразу, Мия выходит, когда звук готов
  const voiceSrcs = useCallback(() => [...new Set(Object.values(dialog.voice ?? {}).map(v => v?.url).filter(Boolean))].map(u => srcOf?.(u)).filter(Boolean), [dialog.voice, srcOf])
  const ring = useCallback(() => {
    const ready = dialogSound.begin({ srcs: voiceSrcs() })
    ringBell(); dlog('ui', 'звонок на стойке — Мия выходит')
    ready.then(() => setRung(true))
  }, [voiceSrcs])
  useEffect(() => { dialogSound.warm(voiceSrcs()) }, [voiceSrcs])
  useEffect(() => () => dialogSound.end(), [])
  useEffect(() => { if (!rung) return undefined; const t = setTimeout(() => setHello(false), task ? 14000 : 8000); return () => clearTimeout(t) }, [task, rung])
  useEffect(() => { dlogReset({ id: dialog.id, seed, turns: dialog.turns.length, voiceLines: Object.keys(dialog.voice ?? {}).length }) }, [dialog, seed])
  useEffect(() => {
    for (const l of run.log.slice(logged.current)) dlog(l.who === 'you' ? 'you' : 'say', { who: l.who, kind: l.kind, text: l.text, ...(l.intent ? { intent: l.intent } : {}) })
    logged.current = run.log.length
  }, [run.log])
  useEffect(() => { dlog('phase', { phase, turn: run.turnId, lights: run.lights.used }) }, [phase, run.turnId, run.lights.used])
  useEffect(() => { if (summary) { dlog('done', summary); onDone?.(summary, run.log) } }, [summary]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!onClose) return undefined
    const onKey = e => { if (e.key === 'Escape') { dlog('ui', 'закрыто клавишей Escape'); onClose() } }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  const listening = phase === 'listening'
  const prev = useMemo(() => { const said = run.log.filter(l => l.who === 'npc').slice(0, Math.max(0, run.npcKey - 1)).filter((l, i, all) => l.text !== run.npc?.text && l.text !== all[i - 1]?.text); return said.slice(-3).map(l => ({ text: l.text, ru: l.ru ?? '' })) }, [run.log, run.npcKey, run.npc]) // до трёх прошлых реплик Мии — «история» над облачком
  const [hist, setHist] = useState(false) // история реплик Мии открыта кнопкой на облачке (переключатель)
  const [trLine, setTrLine] = useState(readTrLine) // настройка: тап по слову даёт перевод всей фразы
  const [autoAt, setAutoAt] = useState(-1) // реплика Мии, после которой микрофон уже включался сам: один автозапуск на реплику
  const onAuto = useCallback(() => setAutoAt(run.npcKey), [run.npcKey])
  const micOff = useCallback(() => setMicKey(k => k + 1), [])
  const turn = turnOf(dialog, run.turnId)
  const [held, setHeld] = useState(null) // ход, на котором панель уже выезжала: пока сцена не ушла с него, панель не прячем
  if (listening && held !== run.turnId) setHeld(run.turnId)
  const panelUp = listening || (phase === 'speaking' && held === run.turnId)
  // Опоры хода — варианты ответа столбиком слева от Мии (DialogVisual): в режиме частей видны с начала хода, иначе включаются после заминки или долгого молчания (run.nudged)
  const parts = isParts(dialog)
  const [drilled] = useState(() => readDrill(dialog.id)) // итог «Репетиции заказа»: что сказано там САМ — в подсказке сначала только смысл (картинка и перевод), английский — по тапу или после паузы
  const options = useMemo(() => (run.nudged && turn ? nudgeOptions(turn, parts)?.items?.map(o => (knownInDrill(drilled, o.text) ? { ...o, known: true } : o)) ?? null : null), [run.nudged, turn, parts, drilled])
  const side = panelUp && !!(options?.length || turn?.visual?.items?.length)
  const [sided, setSided] = useState(false) // Мия выходит по центру, на первых опорах отъезжает вправо и остаётся там до конца сцены (не дёргается туда-сюда)
  if (side && !sided) setSided(true)
  useEffect(() => { if (options?.length && turn) dlog('ui', `опоры хода «${turn.id}»: ${options.map(o => o.text).join(' | ')}`) }, [options]) // eslint-disable-line react-hooks/exhaustive-deps
  // Долгое молчание без попытки: на первом ходу Пит сначала говорит, что слово можно нажать (перевод), потом — варианты; на остальных сразу варианты
  const busy = useRef(false)
  const onBusy = useCallback(b => { busy.current = b }, [])
  const [tipped, setTipped] = useState(false) // про перевод слова уже сказано (или им уже пользуются)
  const wordTip = () => { if (!tipped) { setTipped(true); dlog('ui', 'молчание: Пит подсказывает про перевод слова'); note([PIT_WORD_TIP], 'tip') } }
  const first = run.turnId === dialog.start && !tipped
  useIdleHint({ listening: listening && !sheet, key: `${run.turnId}-${run.attempt}-${run.npcKey}`, busyRef: busy, steps: first ? [[IDLE_MS, wordTip], [IDLE_MS * 2 + 1500, run.hint]] : [[IDLE_MS, run.hint]] })
  const poke = id => { dlog('ui', `тап по картинке «${id}» — Пит: не тыкай пальцем`); note([pitPoke(dialog)], 'poke') }
  // Тап по слову Мии (в облачке или в открытой истории её реплик) — Пит пишет перевод пузырём у своего аватара, он же остаётся в его чате (словарик dialog.gloss; владелец 2026-12-03).
  // Берётся БЛИЖАЙШЕЕ к пальцу слово; слова нет в словарике, тап по облачку мимо слов или включён режим «вся фраза» (настройки ⚙) — перевод реплики целиком. Бесплатно.
  // Облачко лежит под слоем сцены — попадание (и в кнопку истории на облачке) считаем по рамкам.
  const translate = e => {
    const root = rootRef.current, box = root?.querySelector('.dlgBubble')?.getBoundingClientRect()
    if (!box) return
    const far = r => Math.hypot(Math.max(r.left - e.clientX, 0, e.clientX - r.right), Math.max(r.top - e.clientY, 0, e.clientY - r.bottom))
    const btn = root.querySelector('.dlgHistBtn')
    if (btn && far(btn.getBoundingClientRect()) <= 8) { dlog('ui', `история реплик Мии: ${hist ? 'скрыта' : 'показана'}`); setHist(h => !h); return }
    const tok = [...root.querySelectorAll('.dlgScene .dlgTok')].map(el => ({ el, d: far(el.getBoundingClientRect()) })).sort((x, y) => x.d - y.d)[0]
    const inBubble = e.clientX >= box.left && e.clientX <= box.right && e.clientY >= box.top && e.clientY <= box.bottom
    if (!inBubble && !(tok && tok.d <= 14)) return
    const old = inBubble ? null : tok.el.closest('.dlgBubOld'), said = old ? prev[Number(old.dataset.i)] : run.npc
    const whole = said?.ru ? `${said.text} — ${said.ru}` : ''
    const word = tok?.el.textContent?.trim().replace(/[.,!?]+$/, '') ?? '', ru = word && !trLine ? glossOf(dialog, word) : ''
    const text = ru ? `${word} — ${ru}` : whole
    if (!text) return
    setTipped(true) // переводом уже пользуются — подсказка «нажми на слово» не нужна
    dlog('ui', ru ? `тап по слову «${word}» — перевод от Пита` : 'тап по реплике Мии — перевод фразы от Пита')
    note([text], 'tr', true)
  }
  const coach = phase === 'speaking' && line?.who === 'coach' ? line : null
  const closeDown = e => {
    const r = e.currentTarget.getBoundingClientRect()
    const top = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)
    dlog('ui', `нажато «Назад»; поверх кнопки: ${top === e.currentTarget || e.currentTarget.contains(top) ? 'сама кнопка' : `${top?.tagName?.toLowerCase()}.${String(top?.className ?? '').slice(0, 40)}`}`)
  }
  const send = (comment, opts) => sendLogs({ comment, ...opts, journal: dialogJournal() })
  return (
    <div className="dlg" data-phase={phase} data-hist={hist && prev.length ? '' : undefined} data-side={sided ? '' : undefined} data-mia={rung ? undefined : 'away'} ref={rootRef} onPointerDownCapture={dialogSound.gesture}>
      <div className="dlgScene" onClick={translate}>
        <DialogBackdrop />
        {npcLine && <DialogMia key={run.npcKey} line={npcLine} at={run.npcAt} onEnded={run.lineDone} srcOf={srcOf} prev={prev} hist={hist} hold={!rung} />}
      </div>
      <DialogCounter wait={!rung} onRing={ring} />
      {onClose && <BackButton className="dlgClose" label="Выйти из сцены" data-popup-pass="" onPointerDown={closeDown} onClick={onClose} data-testid="dialog-close" />}
      <div className="dlgTop"><DialogLights stars={run.stars} /></div>
      {admin && (
        <div className="dlgAdmin">
          <SendLogButton className="dlgLogBtn" label="📤" title="Лог сцены в GitHub" prefill={`[финал ${dialog.id ?? ''}, сцена]`} send={send} onOpen={() => dlog('ui', 'открыт попап отправки лога')} data-testid="dialog-send-log" />
          <DialogSettings trLine={trLine} onTrLine={setTrLine} />
          <AdminAnswers turn={turn} />
        </div>
      )}
      <DialogVisual visual={turn?.visual ?? null} options={options} visible={side} onPoke={poke} />
      <PitToasts notes={notes} hideKey={answers} />
      <PitSheet open={sheet} onToggle={() => { dlog('ui', `чат с Питом: ${sheet ? 'свернут' : 'открыт'}`); setSheet(o => !o); setHello(false) }} history={history} canAsk={listening} onHelp={run.help}
        speaking={coach} voice={dialog.voice} srcOf={srcOf} at={run.idx} onEnded={run.lineDone} greeting={hello} hello={task ?? pitHello(dialog)} />
      <div className={`dlgPanel${panelUp ? ' is-up' : ''}`} ref={panelRef} aria-hidden={!panelUp} inert={!listening || undefined}>
        {turn && <DialogListener key={`${run.attempt}-${micKey}`} turn={turn} listening={listening} typing={typing} onHeard={run.heard} onBusy={onBusy} onCancel={micOff} auto={!sheet && autoAt !== run.npcKey} onAuto={onAuto} />}
        <div className="dlgActions">
          <button type="button" className="dlgBtn dlgBtn--slow" onClick={run.repeat} disabled={!listening} title="Мия повторит медленнее" data-testid="dialog-repeat"><Turtle size={18} aria-hidden="true" />Ещё раз</button>
          <button type="button" className="dlgBtn dlgBtn--type" data-popup-pass="" onClick={() => { dlog('ui', `ввод текстом: ${typing ? 'выкл' : 'вкл'}`); setTyping(t => !t) }} disabled={!listening} aria-pressed={typing} data-testid="dialog-type-toggle">
            {typing ? 'Микрофон' : 'Ответить текстом'}
          </button>
        </div>
      </div>
    </div>
  )
}
