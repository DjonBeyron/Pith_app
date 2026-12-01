import { memo, useCallback, useEffect, useMemo, useRef } from 'react'
import SceneRenderer from '../../scene/v2/SceneRenderer.jsx'
import { miaScene } from './miaScene.js'
import { dlog } from './dialogLog.js'
import { getSceneAudioElement } from '../../scene/v2/sceneAudioUnlock.js'

// Мия в сцене говорит одну реплику (облачко с английским текстом, озвучка, рот). Сцена пересоздаётся на каждую реплику (key снаружи) и после
// конца остаётся с последней репликой на экране, пока говорит ученик. at — номер реплики в очереди экрана: onEnded(at) зовётся ОДИН раз —
// когда режиссёр сцены дошёл до 'ended', либо по страховочному таймеру (озвучки нет и голос системы молчит — иначе диалог встал бы).
// Запуск — apiRef.play() сразу после монтирования (жест «Начать» экран уже дал: звук разблокирован в тапе).
function DialogMia({ line, at, onEnded, paused = false }) {
  const scene = useMemo(() => miaScene(line), [line])
  const apiRef = useRef(null)
  const doneRef = useRef(false)
  const endRef = useRef(onEnded)
  useEffect(() => { endRef.current = onEnded })
  const t0 = useRef(0) // время появления реплики (ставится при первом событии сцены: Date.now() в рендере не чистый)
  const finish = useCallback(why => { if (!doneRef.current) { doneRef.current = true; dlog('mia', { end: why, ms: Date.now() - t0.current }); endRef.current?.(at) } }, [at])
  const onState = useCallback(s => {
    // журнал: чем реально звучит реплика (audio — файл, speech — голос системы, timer — БЕЗ ЗВУКА) и что с общим <audio> сцен
    const a = getSceneAudioElement()
    if (!t0.current) t0.current = Date.now()
    dlog('mia', { status: s.status, mode: s.mode, ms: Date.now() - t0.current, audio: a ? { paused: a.paused, err: a.error?.code ?? null, ready: a.readyState } : null })
    if (s.status === 'ended') finish('ended')
  }, [finish])
  useEffect(() => {
    if (!t0.current) t0.current = Date.now()
    // после записи iPhone мог оставить звук в «записи» (тихо / в разговорный динамик): на время речи Мии просим «воспроизведение»
    try { const as = globalThis.navigator?.audioSession; if (as && as.type !== 'playback') { dlog('mia', { audioSession: `${as.type}→playback` }); as.type = 'playback' } } catch { /* нет API */ }
    dlog('mia', { say: String(line?.text ?? '').slice(0, 60), audio: line?.audio ? 'файл' : 'нет файла (голос системы)', duration: line?.duration ?? null })
    const t = setTimeout(() => apiRef.current?.play?.(), 60)
    // страховка: файл известной длины — конец через длину + 0,9 с (сцена могла не прислать 'ended'), иначе по длине текста
    const guard = setTimeout(() => finish('страховка'), line?.duration ? Math.round(line.duration * 1000) + 900 : 5000 + String(line?.text ?? '').length * 110)
    return () => { clearTimeout(t); clearTimeout(guard) }
  }, [line, finish])
  return <SceneRenderer scene={scene} mode="live" apiRef={apiRef} onState={onState} paused={paused} showProgress={false} />
}

export default memo(DialogMia)
