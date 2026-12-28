import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import SceneRenderer from '../../scene/v2/SceneRenderer.jsx'
import { miaScene } from './miaScene.js'
import DialogBubble from './DialogBubble.jsx'
import { dlog } from './dialogLog.js'
import { getSceneAudioElement } from '../../scene/v2/sceneAudioUnlock.js'
import { getLevel } from '../../../shared/lib/level/levelFeed.js'
import { miaRate, REPEAT_RATE } from './miaRate.js'
import { dialogSound } from './dialogSound.js'
import { useIdleCarry } from './idleCarry.js'
import { mouthEnvOf } from './dialogMouthEnv.js'
import { gameAudioSession } from '../../../shared/lib/gameMicSession.js'

// Мия в сцене говорит одну реплику (облачко с английским текстом, озвучка, рот). Сцена пересоздаётся на каждую реплику (key снаружи) и после
// конца остаётся с последней репликой на экране, пока говорит ученик. at — номер реплики в очереди экрана: onEnded(at) зовётся ОДИН раз —
// когда режиссёр сцены дошёл до 'ended', либо по страховочному таймеру (озвучки нет и голос системы молчит — иначе диалог встал бы).
// Рот — всегда по сглаженной громкости самого файла реплики (dialogMouthEnv.js), у любой озвучки, включая ElevenLabs (владелец 2026-12-10: «через ElevenLabs рот не синхронен» —
// тайминги слов бывают сдвинуты, а громкость файла не врёт); огибающей нет (файл не декодировался) — по таймингам слов, штатным способом сцен.
// Запуск — apiRef.play() сразу после монтирования (жест «Начать» экран уже дал: звук разблокирован в тапе).

const THINK_MS = 1260 // пауза Мии перед ответом на сказанное учеником (первая реплика очереди); было 0,8 → 1,5 с — «отвечает слишком быстро», «мгновенно будто отвечает» (владелец 2026-12-10); 1,8 → 1,26 с: «слишком долго думает, сократить на 30 %» (владелец 2026-12-18)
const NEXT_MS = 280  // пауза между её репликами подряд
const OUT_MS = 850   // после звонка: Мия сначала выскакивает из-под стойки целиком (движение 0,23 + 0,585 с, dialog-screen.css — на 35 % быстрее прежнего, владелец 2026-12-19) и только потом говорит
const BUB_MS = 640   // облачко — когда подъём Мии пройден на 70 % (владелец 2026-12-19: «сперва Мия, потом облако»); у вернувшейся Мии ту же задержку держит CSS (data-back)

function DialogMia({ line, at, onEnded, paused = false, srcOf = null, hold = false, outAt = 0, onStart = null, tr = false, ghost = null, back = false, sceneOf = miaScene }) { // hold — Мии ещё нет в сцене (звонок не нажат): реплика ждёт // prev — до трёх прошлых реплик Мии [{ text, ru }], hist — история открыта (кнопка на облачке)
  const scene = useMemo(() => sceneOf(line), [line, sceneOf])
  const mark = useIdleCarry() // покой Мии не начинается заново с каждой репликой (idleCarry.js)
  const apiRef = useRef(null)
  const [rate] = useState(() => (line?.slow ? Math.min(REPEAT_RATE, miaRate(getLevel())) : miaRate(getLevel()))) // темп Мии по уровню слуха ученика: при низком — чуть медленнее (miaRate.js)
  const doneRef = useRef(false)
  const endRef = useRef(onEnded)
  useEffect(() => { endRef.current = onEnded })
  const [over, setOver] = useState(false) // реплика доиграла: облачко показывает весь текст, опрос часов снят
  const srcRef = useRef('') // адрес файла, которым эта реплика пошла в звук: часы читаются, только пока общий элемент играет его
  const want = line?.audio ? (srcOf?.(line.audio) ?? line.audio) : '' // адрес, которым реплика идёт в звук: часы читаются с первого же мига, как элемент заиграл именно его (не ждём подтверждения «звук пошёл» — оно опаздывало, и текст печатался не в такт; владелец 2026-12-10)
  const clock = useCallback(() => { const a = getSceneAudioElement(), s = a?.src ?? ''; return a && !a.paused && s && (s === want || s === srcRef.current || s.endsWith(want)) && Number.isFinite(a.currentTime) ? a.currentTime : null }, [want])
  const [startedAt, setStartedAt] = useState(null) // когда звук реально пошёл (performance.now()): от него проявляются слова облачка
  const t0 = useRef(0) // время появления реплики (ставится при первом событии сцены: Date.now() в рендере не чистый)
  const finish = useCallback(why => { if (!doneRef.current) { doneRef.current = true; dlog('mia', { end: why, ms: Date.now() - t0.current }); endRef.current?.(at) } }, [at])
  const onState = useCallback(s => {
    // журнал: чем реально звучит реплика (audio — файл, speech — голос системы, timer — БЕЗ ЗВУКА) и что с общим <audio> сцен
    const a = getSceneAudioElement()
    if (!t0.current) t0.current = Date.now()
    dlog('mia', { status: s.status, mode: s.mode, ms: Date.now() - t0.current, audio: a ? { paused: a.paused, err: a.error?.code ?? null, ready: a.readyState } : null })
    // звук «пошёл»: файл — когда элемент играет и данные есть (раньше — ещё грузится); голос системы / таймер — сразу
    if (s.status === 'playing') setStartedAt(prev => prev ?? (s.mode !== 'audio' || (a && !a.paused && a.readyState >= 3) ? performance.now() : null))
    if (s.status === 'playing' && a?.src) srcRef.current = a.src
    if (s.status === 'ended') { setOver(true); finish('ended') }
  }, [finish])
  const startRef = useRef(onStart)
  useEffect(() => { startRef.current = onStart })
  useEffect(() => { if (startedAt != null) startRef.current?.(line) }, [startedAt, line]) // голос реплики пошёл — экрану: под прощание падает пицца (pizzaReady.js)
  const held = useRef(hold)
  const [late0] = useState(back) // реплика после возврата убежавшей Мии: облачко и голос — когда она уже вылезла из-под стойки
  const [backN, setBackN] = useState({ n: 0, was: back }) // сколько раз Мия вернулась, пока стоит эта реплика (перевод, микрофон): облачко получает СВОЙ класс появления и хранит его — метка экрана data-back гаснет по таймеру, и смена имени анимации запускала появление облачка заново (владелец 2026-12-19: «дёргается, повторяя анимацию», «ложные срабатывания»)
  if (back !== backN.was) setBackN({ n: backN.n + (back ? 1 : 0), was: back })
  const [said, setSaid] = useState((at > 0 || back) && !hold) // вернувшаяся Мия: облачко в дереве сразу, его появление задерживает CSS // вторая реплика подряд: облачко не пропадает на паузу между репликами (не «скачет»), слова загораются с голосом
  const outRef = useRef(outAt); useEffect(() => { outRef.current = outAt }) // реплика пошла: облачко появляется вместе с голосом — после того, как Мия выскочила / выдержала паузу (владелец 2026-12-10)
  useEffect(() => {
    if (hold) return undefined
    if (!t0.current) t0.current = Date.now()
    // после записи iPhone мог оставить звук в «записи» (тихо / в разговорный динамик): на время речи Мии просим «воспроизведение»
    const src = line?.audio ? (srcOf?.(line.audio) ?? line.audio) : null
    let live = true
    // сессию игры (dialogSound: тип поставлен один раз в тапе по звонку) на каждой реплике не дёргаем
    try { const as = globalThis.navigator?.audioSession; if (as && as.type !== 'playback' && !gameAudioSession.active) { dlog('mia', { audioSession: `${as.type}→playback` }); as.type = 'playback' } } catch { /* нет API */ }
    dlog('mia', { say: String(line?.text ?? '').slice(0, 60), audio: line?.audio ? 'файл' : 'нет файла (голос системы)', duration: line?.duration ?? null })
    // чем прозвучит реплика (буфер игры / свой <audio> в цепочке / общий <audio>) решается прямо перед стартом: буфер файла ждём (dialogSound.wait), иначе первые реплики уходили запасным путём
    const pre = dialogSound.wait(src, rate) // файл реплики грузится и декодируется, ПОКА Мия «думает» (журнал владельца 2026-12-18: ожидание шло после паузы — облачко появлялось через 3,3 с)
    const gone = outRef.current ? performance.now() - outRef.current : 0
    const wait = held.current ? Math.max(300, OUT_MS - gone) : late0 ? OUT_MS : at === 0 ? THINK_MS : NEXT_MS
    const b = setTimeout(() => setSaid(true), held.current ? Math.max(0, BUB_MS - gone) : wait) // облачко с тусклым текстом встаёт сразу, не дожидаясь загрузки звука; слова разгораются с голосом
    const t = setTimeout(() => pre.then(() => { if (!live) return; setSaid(true); dialogSound.prepare(src, rate); apiRef.current?.play?.() }), wait) // после звонка — сначала выскочить из-под стойки; на ответ ученика Мия отвечает не мгновенно (владелец 2026-12-10: «естественная задержка»)
    // страховка только на случай, что звук так и не пошёл: файл грузится до секунды (журнал v3.3.411) — запас 3,5 с поверх длины; раньше было +0,9 с и реплику обрывали на полуслове
    const guard = setTimeout(() => finish('страховка'), line?.duration ? Math.round((line.duration * 1000) / rate) + 3500 : 5000 + String(line?.text ?? '').length * 110)
    const late = setTimeout(() => setStartedAt(prev => prev ?? performance.now()), wait + 1500) // звук не подтвердил старт — слова всё равно проявятся
    return () => { live = false; clearTimeout(b); clearTimeout(t); clearTimeout(guard); clearTimeout(late) }
  }, [line, finish, rate, hold, srcOf, at, late0])
  return (
    <SceneRenderer scene={scene} mode="live" rate={rate} apiRef={apiRef} onState={onState} paused={paused} showProgress={false} display="none" audioSrcOf={srcOf} audioEnvOf={mouthEnvOf} keepIdle>
      <i ref={mark} hidden />
      {!said && !hold && ghost && <DialogBubble out over text={ghost.text} ru={ghost.ru} trOn={ghost.trOn} />}
      {said && <DialogBubble next={at > 0 && !late0} text={line?.text ?? ''} words={line?.words?.length ? line.words : line?.mouth ?? null} duration={line?.duration ?? null} startedAt={startedAt} rate={rate} clock={line?.audio ? clock : null} over={over} ru={line?.ru ?? ''} trOn={tr} back={late0 || backN.n ? (backN.n % 2 ? 'a' : 'b') : ''} />}
    </SceneRenderer>
  )
}

export default memo(DialogMia)
