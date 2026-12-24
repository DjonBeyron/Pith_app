import { useEffect, useRef } from 'react'
import { fallbackMs } from '../../../scene/v2/linePlayback.js'
import { knownDurationSec } from '../../../scene/v2/audioLine.js'
import { getSceneAudioElement } from '../../../scene/v2/sceneAudioUnlock.js'
import { ringAngles, arcsOf } from './sceneRingHalves.js'
import { lineDurationMs } from './sceneProgressPlan.js'

// Кольцо кружка «строго по часам звука» — необязательный режим (SceneModule clockRing; кружок Пита в чате финала-диалога). В уроках кольцо ведёт
// useSceneProgress.js (оценки длительности, якоря, WAAPI) — там это не меняется. Здесь ни оценок, ни якорей, ни анимаций с длительностью:
//   p = (Σ длин уже доигранных реплик + позиция в текущей) / Σ длин всех реплик,
// где позиция в текущей — currentTime общего <audio> сцен (доля файла: currentTime / duration элемента, а до метаданных — по длине из плана),
// длины — audioMeta.durationMs реплик (нет — конец последнего слова, нет и его — оценка по тексту). Пока файл не зазвучал (currentTime = 0), кольцо стоит:
// в начале — в нуле, на стыке реплик — в конце прошлой. Назад не идёт никогда (значение внутри прохода монотонно): на стыке элемент уже держит новый
// файл с currentTime = 0, а номер реплики от режиссёра приходит кадром позже. 'ended' — ровно 1 сразу, 'idle' и новый проход — 0.
// Реплика без файла (таймер, mode ≠ 'audio') идёт по часам страницы от прихода состояния (at) за свою плановую длину.
// Кадр — requestAnimationFrame, только пока status = 'playing'; transform дуги пишется, только когда её угол сменился (ни setState, ни атрибутов на кадр).

/** Длины реплик в медиа-времени, мс (без деления на скорость: currentTime — тоже медиа-время) */
export function planMediaMs(scene) {
  const tl = Array.isArray(scene?.timeline) ? scene.timeline : []
  return tl.map(l => { const s = l?.audioUrl ? knownDurationSec(l, l.wordTimings) : null; return Math.max(1, Math.round(s ? s * 1000 : fallbackMs(typeof l?.text === 'string' ? l.text : ''))) })
}

/** Значение кольца 0…1: plan — длины реплик, index — текущая, frac — доля текущей (0…1), floor — ниже него не опускаемся */
export function clockValue({ plan, index, frac, floor = 0 }) {
  const total = plan.reduce((a, b) => a + b, 0)
  if (!(total > 0)) return floor
  const before = plan.slice(0, index).reduce((a, b) => a + b, 0)
  const f = Math.min(1, Math.max(0, Number.isFinite(frac) ? frac : 0))
  return Math.max(floor, Math.min(1, (before + (plan[index] ?? 0) * f) / total))
}

/** Доля текущей реплики по часам элемента: currentTime / duration, а пока длины файла нет — по плану */
export function audioFrac(el, planMs) {
  const t = el?.currentTime
  if (!Number.isFinite(t) || t <= 0) return 0
  const d = el.duration
  return Number.isFinite(d) && d > 0 ? t / d : (planMs > 0 ? t * 1000 / planMs : 0)
}

const rot = deg => `rotate(${Math.round(deg * 100) / 100}deg)`

// ringRef — тот же элемент кольца, что у useSceneProgress (SceneCircleView); getAudio/raf/now — для тестов
export function useSceneClockRing({
  ringRef, scene, rate = 1, status, index, run = 0, at, mode = 'timer', enabled = false, trace = null,
  getAudio = getSceneAudioElement, raf = cb => requestAnimationFrame(cb), caf = id => cancelAnimationFrame(id), now = () => performance.now(),
}) {
  const s = useRef({ floor: 0, prev: { status: 'idle', index: 0, run: -1 }, r: null, l: null })
  const live = useRef(null)
  useEffect(() => { live.current = { scene, rate, mode, at, trace } }, [scene, rate, mode, at, trace])

  useEffect(() => {
    const el = ringRef.current
    if (!enabled || !el) return undefined
    const st = s.current
    const arcs = arcsOf(el)
    const put = v => {
      const a = ringAngles(v), r = rot(a.r), l = rot(a.l)
      if (st.r !== r && arcs.r) { st.r = r; arcs.r.style.transform = r }
      if (st.l !== l && arcs.l) { st.l = l; arcs.l.style.transform = l }
    }
    const set = v => { st.floor = v; put(v); if (el.dataset) el.dataset.progress = String(Math.round(v * 1000) / 1000) }
    const prev = st.prev
    st.prev = { status, index, run }
    const plan = planMediaMs(live.current.scene)
    if (status === 'idle') { set(0); return undefined }
    if (status === 'ended') { set(1); live.current.trace?.('кольцо по часам: ended → 1.000'); return undefined }
    if (status !== 'playing') return undefined // пауза: стоим на месте
    const fresh = prev.status === 'idle' || prev.status === 'ended' || (index === 0 && prev.status === 'playing' && (prev.index > 0 || (plan.length === 1 && prev.run !== run)))
    if (fresh) set(0)
    live.current.trace?.(`кольцо по часам: реплика ${index + 1}/${plan.length} от ${st.floor.toFixed(3)}${fresh ? ' (новый проход)' : ''}, длины=[${plan.join(',')}]`)
    let id = 0
    const tick = () => {
      const L = live.current
      const frac = L.mode === 'audio'
        ? audioFrac(getAudio(), plan[index])
        : (now() - (typeof L.at === 'number' ? L.at : now())) / lineDurationMs(L.scene, L.scene?.timeline?.[index], { rate: L.rate })
      st.floor = clockValue({ plan, index, frac, floor: st.floor })
      put(st.floor)
      id = raf(tick)
    }
    id = raf(tick)
    return () => { caf(id); if (el.dataset) el.dataset.progress = String(Math.round(st.floor * 1000) / 1000) }
  }, [enabled, status, index, run, ringRef]) // eslint-disable-line react-hooks/exhaustive-deps -- getAudio/raf/caf/now — инъекции тестов; сцена и режим читаются из live на кадре
}
