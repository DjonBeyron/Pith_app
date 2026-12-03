import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { X } from 'lucide-react'
import DialogMia from './DialogMia.jsx'
import DialogListener from './DialogListener.jsx'
import { pitHello, pitPoke } from '../dialogDefaults.js'
import PitSheet from './PitSheet.jsx'
import DialogVisual from './DialogVisual.jsx'
import DialogLights from './DialogLights.jsx'
import AdminAnswers from './AdminAnswers.jsx'
import DialogOptions from './DialogOptions.jsx'
import DialogWordTip from './DialogWordTip.jsx'
import { nudgeOptions } from '../engine/dialogNudge.js'
import { glossOf } from '../engine/dialogGloss.js'
import SendLogButton from '../../../shared/ui/SendLogButton.jsx'
import { sendLogs } from '../../../shared/lib/logUpload.js'
import { useDialogRun } from './useDialogRun.js'
import { useKeyboardInset } from './useKeyboardInset.js'
import { useSceneFit } from './useSceneFit.js'
import { helpHistory } from './dialogRun.js'
import { dlog, dlogReset, dialogJournal } from './dialogLog.js'
import { turnOf } from '../engine/dialogDirector.js'
import { withVoice } from '../dialogVoice.js'
import '../../../styles/dialog-screen.css'
import '../../../styles/dialog-pit.css'

// Экран финала-диалога: сцена с Мией на весь экран; слева сверху «Закрыть» (такой же, как в «Встряхнём память»: `.wlClose`), три огонька, (админу) «лог в GitHub» и «✓ что сказать»,
// справа сверху — аватар Пита (мини-чат: окно с историей помощи; в начале у аватара «висит» приветствие). Снизу панель ПОВЕРХ сцены (сцена не двигается): микрофон, «Ещё раз» и
// «Ответить текстом» (круг плавно заменяется окном ввода). «🐢 Ещё раз» — Мия повторяет медленнее. Тап по слову Мии — перевод плашкой сверху (как в ленте); после заминки по бокам
// от микрофона появляются варианты ответа с переводом (DialogOptions) — Пит для этого не открывается. Панель уезжает вниз, только когда сцена идёт ДАЛЬШЕ (новый ход): пока Мия говорит внутри того же хода — повторяет по «Ещё раз»,
// переспрашивает молчащего, отвечает встречной репликой, говорит Пит — панель остаётся на месте (владелец 2026-12-03), микрофон просто ждёт конца реплики.
// «Закрыть» работает всегда: свой слой над всем (z-index выше попапов), попап микрофона её тап не глушит (data-popup-pass), Escape, лог нажатия (и что лежит поверх, если не прошло).
// dialog — JSON pit-dialog; srcOf — прогретая озвучка (useVoiceWarm); onDone(summary, log) — диалог закончен; admin — кнопки админа (лог, «что сказать»).
export default function DialogScreen({ dialog, seed = 0, admin = false, srcOf = null, onDone, onClose }) {
  const run = useDialogRun(dialog, { seed })
  const { phase, line, summary } = run
  const rootRef = useRef(null)
  const panelRef = useRef(null)
  useKeyboardInset(rootRef)
  useSceneFit(rootRef, panelRef) // сдвиг и масштаб сцены по размерам экрана и панели: лицо Мии над панелью даже на маленьком экране
  const logged = useRef(0)
  const npcLine = useMemo(() => withVoice(run.npc, dialog.voice), [run.npc, dialog.voice]) // озвучка Мии из dialog.voice (по тексту реплики); нет озвучки — голос системы
  const [sheet, setSheet] = useState(false) // окно чата с Питом: открывается на помощи (кнопкой или голосом) и по тапу на аватар, закрывается на ответе ученика
  const [typing, setTyping] = useState(false) // режим «ответить текстом»
  const [micKey, setMicKey] = useState(0) // растёт, когда запись выключили повторным тапом: слушатель пересоздаётся (микрофон гаснет, ответа нет)
  const [hello, setHello] = useState(true) // приветствие Пита у аватара: висит несколько секунд, до первого ответа / открытия чата
  const [pokes, setPokes] = useState([]) // «не тыкай пальцем»: тап по картинке варианта — Пит отвечает в мини-чате (не ход, бесплатно); at — после какой записи истории
  const history = useMemo(() => { const h = helpHistory(run.log); const out = []; for (let i = 0; i <= h.length; i++) { for (const p of pokes) if (p.at === i) out.push({ side: 'pit', text: p.text, kind: 'poke' }); if (i < h.length) out.push(h[i]) } return out }, [run.log, pokes])
  const helpCount = history.length
  useEffect(() => { if (helpCount > 0) setSheet(true) }, [helpCount]) // eslint-disable-line react-hooks/set-state-in-effect
  const answers = useMemo(() => run.log.filter(l => l.who === 'you' && l.kind !== 'help' && l.kind !== 'repeat' && !(l.kind === 'side' && l.intent === 'help')).length, [run.log]) // настоящие ответы (не просьбы о помощи)
  // Ответ ученика сворачивает чат Пита — кроме случая, когда Пит как раз ответил на этот ответ (образец после трёх неудач): тогда окно открыто, чтобы подсказку увидели
  useEffect(() => { const i = run.log.findLastIndex(l => l.who === 'you'); setSheet(i >= 0 && run.log.slice(i + 1).some(l => l.who === 'coach')); setTyping(false); if (answers > 0) setHello(false) }, [answers]) // eslint-disable-line react-hooks/set-state-in-effect, react-hooks/exhaustive-deps
  useEffect(() => { const t = setTimeout(() => setHello(false), 8000); return () => clearTimeout(t) }, [])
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
  const [held, setHeld] = useState(null) // ход, на котором панель уже выезжала: пока сцена не ушла с него, панель не прячем
  if (listening && held !== run.turnId) setHeld(run.turnId)
  const panelUp = listening || (phase === 'speaking' && held === run.turnId)
  const poke = id => {
    dlog('ui', `тап по картинке «${id}» — Пит: не тыкай пальцем`)
    const at = helpHistory(run.log).length
    setPokes(list => (list.at(-1)?.at === at && list.at(-1)?.text === pitPoke(dialog) ? list : [...list, { at, text: pitPoke(dialog) }])) // подряд одно и то же не повторяем
    setSheet(true); setHello(false)
  }
  // Тап по слову в облачке Мии — перевод слова плашкой сверху, как в ленте (DialogWordTip; словарик dialog.gloss); мимо слова или слова нет в словарике — перевод всей реплики.
  // Бесплатно, звезду не отнимает, Пит не открывается. Облачко лежит под слоем сцены, поэтому попадание считаем по рамкам слов.
  const [tip, setTip] = useState(null)
  const closeTip = useCallback(() => setTip(null), [])
  useEffect(() => { setTip(null) }, [run.npcKey]) // eslint-disable-line react-hooks/set-state-in-effect -- новая реплика: старый перевод убираем
  const translate = e => {
    const root = rootRef.current, bub = root?.querySelector('.dlgBubble'), box = bub?.getBoundingClientRect()
    if (!box || e.clientX < box.left || e.clientX > box.right || e.clientY < box.top || e.clientY > box.bottom) return
    const host = root.getBoundingClientRect(), inside = (r, pad = 3) => e.clientX >= r.left - pad && e.clientX <= r.right + pad && e.clientY >= r.top - pad && e.clientY <= r.bottom + pad
    const tok = [...bub.querySelectorAll('.dlgTok')].find(el => inside(el.getBoundingClientRect()))
    const word = tok?.textContent?.trim() ?? '', ru = word ? glossOf(dialog, word) : ''
    const text = ru ? `${word.replace(/[.,!?]+$/, '')} — ${ru}` : run.npc?.ru
    if (!text) return
    const r = (ru ? tok : bub).getBoundingClientRect()
    dlog('ui', ru ? `тап по слову «${word}» — перевод` : 'тап по облачку Мии — перевод реплики')
    setTip({ x: r.left + r.width / 2 - host.left, y: r.top - host.top, blockTop: box.top - host.top, hostW: host.width, text })
  }
  const coach = phase === 'speaking' && line?.who === 'coach' ? line : null
  const turn = turnOf(dialog, run.turnId)
  const options = useMemo(() => (run.nudged && turn ? nudgeOptions(turn) : null), [run.nudged, turn]) // варианты ответа: только после заминки на этом ходе
  const closeDown = e => {
    const r = e.currentTarget.getBoundingClientRect()
    const top = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)
    dlog('ui', `нажато «Закрыть»; поверх кнопки: ${top === e.currentTarget ? 'сама кнопка' : `${top?.tagName?.toLowerCase()}.${String(top?.className ?? '').slice(0, 40)}`}`)
  }
  const send = (comment, opts) => sendLogs({ comment, ...opts, journal: dialogJournal() })
  return (
    <div className="dlg" data-phase={phase} ref={rootRef}>
      <div className="dlgScene" onClick={translate}>
        {npcLine && <DialogMia key={run.npcKey} line={npcLine} at={run.npcAt} onEnded={run.lineDone} srcOf={srcOf} />}
      </div>
      {onClose && <button type="button" className="wlClose dlgClose" data-popup-pass="" onPointerDown={closeDown} onClick={onClose} aria-label="Закрыть" data-testid="dialog-close"><X size={20} /></button>}
      <div className="dlgTop">
        <DialogLights stars={run.stars} />
        {admin && <SendLogButton className="dlgLogBtn" label="📤 лог" prefill={`[финал ${dialog.id ?? ''}, сцена]`} send={send} onOpen={() => dlog('ui', 'открыт попап отправки лога')} data-testid="dialog-send-log" />}
        {admin && <AdminAnswers turn={turn} />}
      </div>
      <DialogWordTip tip={tip} onClose={closeTip} />
      {turn?.visual && <DialogVisual key={turn.id} visual={turn.visual} visible={listening} onPoke={poke} />}
      <PitSheet open={sheet} onToggle={() => { dlog('ui', `чат с Питом: ${sheet ? 'свернут' : 'открыт'}`); setSheet(o => !o); setHello(false) }} history={history} canAsk={listening} onHelp={run.help}
        speaking={coach} voice={dialog.voice} srcOf={srcOf} at={run.idx} onEnded={run.lineDone} greeting={hello} hello={pitHello(dialog)} />
      <div className={`dlgPanel${panelUp ? ' is-up' : ''}`} ref={panelRef} aria-hidden={!panelUp} inert={!listening || undefined}>
        {turn && <DialogListener key={`${run.attempt}-${micKey}`} turn={turn} listening={listening} typing={typing} onHeard={run.heard} onCancel={() => setMicKey(k => k + 1)} />}
        <div className={`dlgOptsBox${typing ? ' is-type' : ''}`}><DialogOptions options={options} /></div>
        <div className="dlgActions">
          <button type="button" className="dlgBtn" onClick={run.repeat} disabled={!listening} title="Мия повторит медленнее" data-testid="dialog-repeat">🐢 Ещё раз</button>
          <button type="button" className="dlgBtn dlgBtn--type" data-popup-pass="" onClick={() => { dlog('ui', `ввод текстом: ${typing ? 'выкл' : 'вкл'}`); setTyping(t => !t) }} disabled={!listening} aria-pressed={typing} data-testid="dialog-type-toggle">
            {typing ? 'Микрофон' : 'Ответить текстом'}
          </button>
        </div>
      </div>
    </div>
  )
}
