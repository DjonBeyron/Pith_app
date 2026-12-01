import { memo, useCallback, useEffect, useMemo, useRef } from 'react'
import SceneRenderer from '../../scene/v2/SceneRenderer.jsx'
import { miaScene } from './miaScene.js'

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
  const finish = useCallback(() => { if (!doneRef.current) { doneRef.current = true; endRef.current?.(at) } }, [at])
  const onState = useCallback(s => { if (s.status === 'ended') finish() }, [finish])
  useEffect(() => {
    const t = setTimeout(() => apiRef.current?.play?.(), 60)
    const guard = setTimeout(finish, 5000 + String(line?.text ?? '').length * 110)
    return () => { clearTimeout(t); clearTimeout(guard) }
  }, [line, finish])
  return <SceneRenderer scene={scene} mode="live" apiRef={apiRef} onState={onState} paused={paused} showProgress={false} />
}

export default memo(DialogMia)
