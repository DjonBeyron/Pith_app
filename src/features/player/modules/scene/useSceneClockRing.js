import { useEffect, useRef } from 'react'
import { fallbackMs } from '../../../scene/v2/linePlayback.js'
import { knownDurationSec } from '../../../scene/v2/audioLine.js'
import { getSceneAudioElement } from '../../../scene/v2/sceneAudioUnlock.js'
import { setRingValue, animateRing } from './sceneRingHalves.js'
import { lineDurationMs } from './sceneProgressPlan.js'
import { createClockRing } from './sceneClockRingModel.js'

// Кольцо кружка «по часам звука» — необязательный режим (SceneModule clockRing; кружок Пита в чате финала-диалога). В уроках кольцо ведёт
// useSceneProgress.js (оценки длительности и якоря) — там ничего не меняется. Здесь положение берётся у самого <audio>:
//   звук = (Σ длин доигранных реплик и стыков + длина текущей × currentTime / duration) / длина прохода,
// длины — audioMeta.durationMs реплик (нет — конец последнего слова, нет и его — оценка по тексту). Кольцо идёт к этому положению своим ровным ходом
// (sceneClockRingModel.js): на стыке реплик и пока следующий файл стартует — накат с прежней скоростью, после — мягкая подстройка ±18 %, без остановок и шагов назад.
// Рисует ход КОМПОЗИТОР: раз в REPLAN_MS модель отдаёт отрезок на ~0,9 с вперёд, он играется линейной анимацией transform (sceneRingHalves.animateRing).
// Покадровая запись стиля из rAF вставала бы вместе с главным потоком — а на iPhone он занят 0,2–0,4 с на каждой смене файла (журнал v3.3.580: «кольцо втыкается»).
// До первого звука кольцо в нуле; 'ended' — ровно 1; 'idle' — 0; пауза — стоит на месте. Реплика без файла (mode ≠ 'audio') считается по часам страницы от at.
// Работает только при status = 'playing' (один rAF-цикл на кружок: опрос часов; стиль пишется раз в REPLAN_MS).
export const REPLAN_MS = 200
const LIVE_HOLD_MS = 150 // currentTime обновляется не каждый кадр: «звук идёт», пока часы менялись не позже этого

/** Длины реплик в медиа-времени, мс (без деления на скорость: currentTime — тоже медиа-время) */
export function planMediaMs(scene) {
  const tl = Array.isArray(scene?.timeline) ? scene.timeline : []
  return tl.map(l => { const s = l?.audioUrl ? knownDurationSec(l, l.wordTimings) : null; return Math.max(1, Math.round(s ? s * 1000 : fallbackMs(typeof l?.text === 'string' ? l.text : ''))) })
}

/** Доля текущей реплики по часам элемента: currentTime / duration, а пока длины файла нет — по плану */
export function audioFrac(el, planMs) {
  const t = el?.currentTime
  if (!Number.isFinite(t) || t <= 0) return 0
  const d = el.duration
  return Number.isFinite(d) && d > 0 ? t / d : (planMs > 0 ? t * 1000 / planMs : 0)
}

// Время модели — время кадра документа (document.timeline), а анимация стартует ровно в нём (startTime): новый отрезок продолжает прежний без кадра ожидания
// (обычный el.animate() стоит «в ожидании старта» один кадр — кольцо подёргивалось бы на каждом новом плане)
const frameNow = () => (typeof document !== 'undefined' && typeof document.timeline?.currentTime === 'number' ? document.timeline.currentTime : performance.now())
const animateNow = (node, kf, o) => { const a = node.animate(kf, o); try { a.startTime = document.timeline.currentTime } catch { /* стартует сама кадром позже */ } return a }

// ringRef — тот же элемент кольца, что у useSceneProgress (SceneCircleView); getAudio/raf/now — для тестов
export function useSceneClockRing({
  ringRef, scene, rate = 1, status, index, run = 0, at, mode = 'timer', enabled = false, trace = null,
  getAudio = getSceneAudioElement, raf = cb => requestAnimationFrame(cb), caf = id => cancelAnimationFrame(id), now = frameNow,
}) {
  const s = useRef({ model: null, scene: null, prev: { status: 'idle', index: 0, run: -1 }, anim: null })
  const live = useRef(null)
  useEffect(() => { live.current = { scene, rate, mode, at, trace } }, [scene, rate, mode, at, trace])

  useEffect(() => {
    const el = ringRef.current
    if (!enabled || !el) return undefined
    const st = s.current, L = live.current
    const plan = planMediaMs(L.scene)
    if (!st.model || st.scene !== L.scene) { st.model = createClockRing(plan); st.scene = L.scene }
    const m = st.model
    const drop = () => { st.anim?.cancel(); st.anim = null }
    const set = v => { drop(); setRingValue(el, v) }
    const prev = st.prev
    st.prev = { status, index, run }
    const t = now()
    if (status === 'idle') { m.reset(t); set(0); return undefined }
    if (status === 'ended') { L.trace?.(`кольцо по часам: ended, было ${m.p(t).toFixed(3)} → 1.000`); m.reset(t); set(1); return undefined }
    if (status !== 'playing') { const v = m.p(t); m.stop(t); set(v); return undefined } // пауза: стоим на месте
    const fresh = prev.status === 'idle' || prev.status === 'ended' || (plan.length === 1 && prev.run !== run)
    if (fresh) m.reset(t)
    else if (prev.status !== 'playing' || index < prev.index || (index === prev.index && run !== prev.run)) m.rebase(index, t) // продолжение после паузы, повтор реплики: она звучит с начала
    L.trace?.(`кольцо по часам: реплика ${index + 1}/${plan.length} от ${m.p(t).toFixed(3)}${fresh ? ' (новый проход)' : ''}, длины=[${plan.join(',')}] + стыки`)
    let id = 0, lastT = -1, movedAt = -Infinity, wasLive = false, lastPlan = -Infinity
    const tick = () => {
      const n = now(), C = live.current
      // Часы звука опрашиваются каждый кадр (дёшево), а стиль пишется только при новом плане: раз в REPLAN_MS либо сразу, как звук пошёл / встал
      let obs
      if (C.mode === 'audio') {
        const a = getAudio(), ct = a?.currentTime ?? 0
        if (ct !== lastT) { lastT = ct; movedAt = n }
        obs = { index, live: !!a && a.paused === false && ct > 0 && n - movedAt < LIVE_HOLD_MS, frac: audioFrac(a, plan[index]), rate: a?.playbackRate > 0 ? a.playbackRate : 1 }
      } else {
        const d = lineDurationMs(C.scene, C.scene?.timeline?.[index], { rate: C.rate })
        obs = { index, live: true, frac: (n - (typeof C.at === 'number' ? C.at : n)) / d, rate: plan[index] / d }
      }
      if (n - lastPlan >= REPLAN_MS || obs.live !== wasLive) {
        lastPlan = n; wasLive = obs.live
        const { from, steps } = m.plan(n, obs)
        set(from)
        if (steps.length) st.anim = animateRing(el, from, steps, { animate: animateNow }) ?? (setRingValue(el, steps[0].to), null) // нет WAAPI — ступенькой раз в REPLAN_MS
      }
      id = raf(tick)
    }
    id = raf(tick)
    return () => caf(id)
  }, [enabled, status, index, run, ringRef]) // eslint-disable-line react-hooks/exhaustive-deps -- getAudio/raf/caf/now — инъекции тестов; сцена и режим читаются из live на кадре

  useEffect(() => { const st = s.current; return () => { st.anim?.cancel(); st.anim = null } }, [])
}
