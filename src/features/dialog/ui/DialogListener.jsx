import { fixHomophones, capFirst } from './dialogHeardFix.js'
import { memo, useEffect, useMemo, useRef, useState } from 'react'
import SayStage from '../../player/panels/say-phrase/SayStage.jsx'
import SayMicPopup from '../../player/panels/say-phrase/SayMicPopup.jsx'
import { useSayPhrase } from '../../player/panels/say-phrase/useSayPhrase.js'
import { dialogSound } from './dialogSound.js'
import { useSayAutoPopup } from '../../player/panels/say-phrase/useSayAutoPopup.js'
import { useDelayedMicState } from '../../player/panels/say-phrase/useDelayedMicState.js'
import { useHudPopupExit } from '../../../app/hudPopupState.js'
import { micLabel } from '../../../shared/lib/speech/sayMic.js'
import { micVisualState, hasMicAccess } from '../../../shared/lib/speech/sayMicState.js'
import { autoPopupWanted } from '../../../shared/lib/speech/sayAutoPopup.js'
import { dialogSayData } from './dialogSayData.js'
import { isIOSNavigator } from '../../../shared/lib/iosDetect.js'
import { dlog } from './dialogLog.js'
import { micCue } from './micCue.js'
import DialogKeys from './DialogKeys.jsx'
import { judgeTurn } from '../engine/dialogJudge.js'

const TAP_SEEN = 'pithy_dlg_mic_tapped_v1' // микрофоном финала уже пользовались: надпись «Нажмите, чтобы говорить» больше не показываем НИКОГДА (владелец 2026-12-04)
const tapSeen = () => { try { return localStorage.getItem(TAP_SEEN) === '1' } catch { return false } }
const markTap = () => { try { localStorage.setItem(TAP_SEEN, '1') } catch { /* приватный режим */ } }
export const LOCK_MS = 550 // услышан ВЕРНЫЙ ответ и за это время текст не изменился — запись закрывается, ответ засчитан (журнал владельца 2026-12-20: первое «Hi» услышано, но запись ждала дальше, он повторил — вышло «Hi hi» и отказ). Пауза нужна, чтобы «cheese… and pepperoni» не оборвать на «cheese»
const VOICE_LEVEL = 0.05 // уровень микрофона, с которого звук считаем голосом (для журнала)
const FLOW_MAX_MS = 3000 // дольше не ждём первого звука с микрофона: круг включается и без него (журнал 2026-12-21: за 700 мс звук ещё не шёл, и сказанное сразу «Hi» пропало — круг уже был зелёным)
const AUTO_MS = 220 // было 650 мс (журнал владельца 2026-12-20: быстрое «Hi» в ответ на приветствие попадало в эту паузу — микрофон ещё не слушал, «hi не определяется»). Мия уже договорила (событие ended), хвоста хватает 0,2 с. Раньше: пауза перед автозапуском записи: хвост голоса Мии не попадает в микрофон, а прошлый заход распознавания успевает закрыться (слушатель пересоздаётся на каждую попытку — своей паузы между заходами у него нет)

// Круг-микрофон хода диалога: те же компоненты и хук, что «Сказать фразу» и голосовое задание сцены (SayStage / SayMicPopup / useSayPhrase, вид
// круга — micVisualState + useDelayedMicState). Один тап — слушает, остановка сама (Vosk — по концу речи). Здесь только проводка: результат
// попытки отдаётся наверх ОДИН раз (onHeard(text), пустая строка — тишина), а решает, верно ли сказано, режиссёр диалога. Экран пересоздаёт
// слушатель на каждую попытку (key), поэтому счёт неудач «Сказать фразу» (три тишины подряд закрывают микрофон) тут не копится.
// listening — ждём ответа (панель выехала): пока говорит Мия/Пит, круг заблокирован, попап разрешения не всплывает. Слушатель смонтирован всегда, чтобы панель
// не «пустела» при уезде вниз. typing — режим «ответить текстом» (кнопка в нижней панели; владелец 2026-12-01): круг-микрофон ПЛАВНО заменяется окном ввода на том же месте, ничего не
// поднимается; нет распознавания (Firefox, отказ микрофона) — окно ввода тоже доступно. С v3.3.546 ввод — клавиатурой приложения (DialogKeys: горят буквы подсказок хода hints), системная клавиатура не вызывается.
// АВТОМИКРОФОН (владелец 2026-12-03): Мия договорила — запись включается САМА (auto), если доступ к микрофону уже выдан и в этом запуске он уже работал по тапу; на iPhone — только когда
// слушает Vosk (системное распознавание iOS без жеста не стартует и может записать «отказ»). Сбой движка (не «тишина») ответом тоже не считается — ни после автозапуска, ни после тапа. Автозапись, в которую ничего не сказали, ответом НЕ считается: микрофон просто гаснет (серый),
// дальше — по тапу. Запись гасится и тогда, когда очередь ушла от ученика (заговорила Мия или Пит). Пока идёт запись, на месте надписи печатается то, что слышит распознавание (interim).
function DialogListener({ turn, hints = null, onHeard, onCancel = null, onBusy = null, listening = true, typing = false, auto = false, onAuto = null, onIgnore = null, onStart = null }) { // onBusy(true) — ученик УЖЕ говорит (экран не показывает подсказку «молчишь» поверх говорящего)
  const data = useMemo(() => dialogSayData(turn), [turn])
  const sp = useSayPhrase({ data, mic: dialogSound.mic }) // поток микрофона игры (без эхоподавления), открытый тапом по звонку
  const pop = useHudPopupExit(sp.phase === 'explain')
  // Круг зеленеет, только когда звук с микрофона РЕАЛЬНО пошёл (первый ненулевой уровень), а не когда распознавание назвало себя «слушаю» (журнал владельца 2026-12-21: «микрофон зелёный, а настоящий ещё не готов»).
  // Сигнала нет FLOW_MAX_MS — круг включается и без него (не застрять серым); в журнал — через сколько мс от старта записи пошёл звук.
  const [flow, setFlow] = useState(false)
  const flowLevel = sp.level, runAt = useRef(0)
  useEffect(() => {
    if (sp.phase !== 'run' || !flowLevel?.subscribe) return undefined
    runAt.current = Date.now()
    let off = null, got = false
    const on = () => { if (got) return; got = true; setFlow(true) }
    const t = setTimeout(() => { if (!got) dlog('mic', { flow: `нет сигнала ${FLOW_MAX_MS} мс — круг включён без него` }); on() }, FLOW_MAX_MS)
    off = flowLevel.subscribe(v => { if (v > 0) { dlog('mic', { flow: Date.now() - runAt.current }); on(); off?.(); off = null } }) // время первого звука пишем всегда, даже после запасного включения
    return () => { clearTimeout(t); off?.(); setFlow(false) }
  }, [sp.phase, flowLevel])
  const flowing = flow || !flowLevel?.subscribe
  const micTarget = micVisualState({ ...sp.access, phase: sp.phase })
  const micState = useDelayedMicState(micTarget, { settled: sp.perm.isChecked(), noAccess: !hasMicAccess(sp.access), opened: sp.view?.status === 'listening' && flowing, popup: sp.phase === 'explain' })
  const visualPhase = micState === 'locked' && micTarget === 'active' ? 'idle' : sp.phase
  const mic = micLabel({ phase: visualPhase, fallbackReason: sp.fallbackReason, go: sp.go, locked: micState === 'locked' })
  useSayAutoPopup({ visible: listening, phase: sp.phase, open: sp.openExplain, wanted: autoPopupWanted({ visible: listening, phase: sp.phase, taps: sp.taps, micState: micTarget, decision: sp.perm.decide() }) })
  const [quiet] = useState(tapSeen) // слушатель пересоздаётся на каждую попытку — после первого же тапа надписи уже нет
  useEffect(() => { if (sp.phase === 'run') markTap() }, [sp.phase])
  const heardLive = sp.phase === 'run' ? capFirst(fixHomophones(String(sp.view?.interim ?? '').trim(), hints)) : ''
  useEffect(() => { if (heardLive) dlog('mic', { hear: heardLive }) }, [heardLive]) // что слышит распознавание по ходу записи — в журнал (раньше было видно только итог)
  const done = useRef(false) // ответ уже отдан наверх (досрочно, по верному услышанному) — итог записи больше не нужен
  const liveRaw = sp.phase === 'run' ? fixHomophones(String(sp.view?.interim ?? '').trim(), hints) : ''
  useEffect(() => {
    if (!liveRaw || !listening || done.current) return undefined
    const j = judgeTurn(turn, liveRaw), words = t => String(t ?? '').trim().split(/\s+/).filter(Boolean).length
    if (j.kind !== 'intent' || !j.intent?.ideal || words(liveRaw) < words(j.intent.ideal)) return undefined // короче эталона («Large» при эталоне «Large, please») — ученик ещё договаривает: ждём обычного конца записи (журнал владельца 2026-12-20: «please не принялся»)
    const t = setTimeout(() => { if (done.current) return; done.current = true; dlog('mic', { lock: liveRaw, ms: LOCK_MS }); micCue('off'); onHeard(liveRaw) }, LOCK_MS)
    return () => clearTimeout(t)
  }, [liveRaw, listening, turn, onHeard])
  const [typingNow, setTypingNow] = useState(false) // в строке клавиатуры уже есть текст
  useEffect(() => { onBusy?.(!!heardLive || typingNow) }, [heardLive, typingNow, onBusy]) // подсказка ждёт, только пока ученик РЕАЛЬНО говорит или печатает; сама автозапись (до 15 с тишины) её больше не держит — из-за неё подсказки и опаздывали (владелец 2026-12-19)
  const autoRun = useRef(false) // текущая запись включилась сама
  const was = useRef(sp.phase)
  const spRef = useRef(sp)
  const tapAt = useRef(0)
  useEffect(() => { spRef.current = sp })
  const levels = sp.level
  useEffect(() => { // когда микрофон ВПЕРВЫЕ услышал громкий звук (мс от старта записи): видно, сказал ли ученик «Hi» раньше, чем распознавание его выдало (журнал владельца 2026-12-20: «hi не срабатывает сразу»)
    if (sp.phase !== 'run' || !levels?.subscribe) return undefined
    let off = null
    off = levels.subscribe(v => { if (v > VOICE_LEVEL) { dlog('mic', { voice: Date.now() - tapAt.current, level: Math.round(v * 100) / 100 }); off?.(); off = null } })
    return () => off?.()
  }, [sp.phase, levels])
  useEffect(() => {
    const before = was.current
    was.current = sp.phase
    if (before === sp.phase) return
    if (sp.phase === 'run' && before === 'explain') tapAt.current = Date.now() // запись пошла с кнопки попапа, а не с круга
    const cur = spRef.current
    dlog('mic', { phase: `${before}→${sp.phase}`, engine: cur.engine, ...(cur.errorCode ? { error: cur.errorCode } : {}), ...(cur.fallbackReason ? { fallback: cur.fallbackReason } : {}), ...(before === 'run' ? { ms: Date.now() - tapAt.current, heard: cur.verdict?.heard ?? '', by: cur.view?.raw?.stopBy ?? cur.view?.error ?? undefined } : {}) }) // by — что остановило запись: auto / full / max / silence / manual (Vosk) или код системного движка (silence…)
    if (sp.phase === 'run') { micCue('on'); onStart?.() } // запись пошла (тапом или сама): сигнал «включился»
    if (before === 'run') micCue('off') // любой выход из записи: услышал, тишина, сбой
    if (before !== 'run' || done.current) return
    if (sp.phase !== 'passed' && sp.phase !== 'failed') return
    const heard = cur.verdict?.heard ?? ''
    const broke = !heard && cur.errorCode && cur.errorCode !== 'no-speech' // сбой движка (aborted, network, audio-capture, vosk…), а не молчание ученика
    if (autoRun.current && !broke && !heard) onIgnore?.() // автозапись прошла в тишине: ученик не отвечает
    if ((autoRun.current || broke) && !heard && onCancel) { dlog('mic', { skip: broke ? `сбой движка (${cur.errorCode}) — ответом не считается` : 'автозапись: тишина — микрофон выключен, ответом не считается' }); onCancel() } else onHeard(heard)
  }, [sp.phase, onHeard, onCancel, onIgnore, onStart])
  const canAuto = auto && listening && !typing && sp.phase === 'idle' && micTarget === 'ready' && !!sp.access?.sessionOk
  useEffect(() => {
    if (!canAuto) return undefined
    const t = setTimeout(() => {
      const cur = spRef.current, engine = cur.engineNext()
      // Без жеста безопасно стартует Vosk (поток уже разрешён) и системное распознавание там, где браузер сам подтвердил доступ (Permissions API: granted) — не iPhone: там оно вне жеста даёт «отказ» и закрыло бы микрофон до конца запуска
      if (cur.phase !== 'idle' || (engine !== 'vosk' && (cur.access?.permission !== 'granted' || isIOSNavigator(globalThis.navigator)))) return
      autoRun.current = true; tapAt.current = Date.now(); dlog('mic', { auto: 'старт', engine }); onAuto?.(); cur.tapMic()
    }, AUTO_MS)
    return () => clearTimeout(t)
  }, [canAuto, onAuto])
  useEffect(() => { if (!listening && sp.phase === 'run' && onCancel) { dlog('mic', { off: 'очередь ушла от ученика — запись выключена' }); micCue('off'); onCancel() } }, [listening, sp.phase, onCancel])
  // Повторный тап по микрофону во время записи ВЫКЛЮЧАЕТ его (владелец 2026-12-01): запись гасится без ответа и без штрафа — экран пересоздаёт слушатель (onCancel), микрофон снова готов. Защита от двойного тапа — 400 мс.
  const tap = () => {
    if (sp.phase === 'run' && onCancel && Date.now() - tapAt.current > 400) { dlog('mic', { cancel: true, ms: Date.now() - tapAt.current }); micCue('off'); onCancel(); return }
    autoRun.current = false; tapAt.current = Date.now(); dlog('mic', { tap: true, phase: sp.phase, state: micState, access: sp.access?.checked ? sp.access : 'не проверен' }); sp.tapMic()
  }
  useEffect(() => { if (typing && sp.phase === 'run' && onCancel) { dlog('mic', { off: 'выбран ответ текстом — запись выключена' }); micCue('off'); onCancel() } }, [typing, sp.phase, onCancel]) // иначе автозапись дошла бы в тишине и Мия «убежала» бы от печатающего ученика (владелец 2026-12-17)
  useEffect(() => { if (typing && sp.phase === 'explain') sp.cancelExplain() }, [typing, sp.phase]) // eslint-disable-line react-hooks/exhaustive-deps -- выбрали ввод текстом: попап про микрофон не нужен
  const noMic = !!sp.fallbackReason
  return (
    <div className="dlgListener" data-no-unlock data-mode={typing ? 'type' : 'voice'} data-heard={heardLive ? '' : undefined} data-quiet={quiet && visualPhase === 'idle' && micState !== 'locked' && !sp.fallbackReason ? '' : undefined}>
      <div className="dlgLayer dlgLayer--voice" inert={typing || undefined}>
        <div className="sayPanel dlgMicPanel">
          <div className="sayInner">
            <div className="sayBody dlgMicBody">
              <SayStage label={mic.label} mode={mic.mode} state={micState} level={sp.level} disabled={noMic || !listening || typing} onTap={tap} />
            </div>
          </div>
        </div>
        <p className="dlgHeard" aria-live="off" data-testid="dialog-heard">{heardLive.split(/\s+/).filter(Boolean).map((w, i) => <span key={i}>{w} </span>)}</p>
      </div>
      <DialogKeys hints={hints} on={typing && listening} onSend={t => { dlog('you', { typed: true }); onHeard(t) }} onBusy={setTypingNow} />
      {pop.shown && <SayMicPopup kind={sp.explainKind} closing={pop.closing} onConfirm={sp.confirmExplain} onCancel={sp.cancelExplain} />}
    </div>
  )
}

export default memo(DialogListener)
