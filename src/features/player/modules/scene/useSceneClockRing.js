import { useEffect, useRef } from 'react'
import { fallbackMs } from '../../../scene/v2/linePlayback.js'
import { knownDurationSec } from '../../../scene/v2/audioLine.js'
import { getSceneAudioElement } from '../../../scene/v2/sceneAudioUnlock.js'
import { setRingValue, animateRing } from './sceneRingHalves.js'
import { lineDurationMs } from './sceneProgressPlan.js'
import { ringTimeline, soundPos, ringFix, ringEnd, soundUsable, STALL_MS, START_LAG_MS } from './sceneClockRingModel.js'

// Кольцо кружка «по часам звука» — необязательный режим (SceneModule clockRing; кружок Пита в чате финала-диалога). В уроках кольцо ведёт
// useSceneProgress.js — там ничего не меняется. Схема (четвёртая, владелец 2026-12-24: «всё равно чуть-чуть подлагивает») — кольцо «тупое»:
//  · ОДНА анимация на весь проход: когда первый файл реально зазвучал, создаётся линейная анимация 0 → 1 длиной T = Σ длин файлов + стыки
//    (sceneClockRingModel.js) — по объекту Animation на каждую из двух половинок, с общим временем старта. Дальше её ведёт композитор;
//  · в обычном ходе хук её НЕ ТРОГАЕТ: ни стиля, ни атрибутов, ни скорости. Раз в POLL_MS таймер (не rAF) сверяет положение анимации
//    (currentTime — без чтения стиля) с часами звука; расхождение < 350 мс — ничего не делаем. Разошлись сильнее — одна смена скорости
//    (0,85 или 1,15) до схождения в 100 мс и обратно 1. Звука нет дольше 1,2 с или сцена на паузе — анимация на паузе;
//  · пока анимации ещё нет или она на паузе (ждём звук — доли секунды), часы опрашиваются чаще, раз в WAIT_MS: кольцо стартует ровно со звуком;
//  · 'ended' — доводка до 1 (остаток < 3 % — сразу, иначе за 200 мс); 'idle' и новый проход (повтор, перезапуск сорванной реплики) — 0 и новая
//    анимация с первого звука; продолжение после паузы — с начала реплики (режиссёр играет её заново).
// Половинки на transform ведёт композитор — кольцо не встаёт, когда главный поток занят сменой файла (0,2–0,4 с на iPhone).
// Журналу чата (circleLog.js) положение отдаёт clockRingProbe() — из currentTime анимации, вычисленный стиль дуг никто не читает.
export const POLL_MS = 500
export const WAIT_MS = 50

const probes = new Set() // по одной на смонтированный кружок; отвечает тот, у кого идёт анимация
/** Где кольцо играющего кружка: { p — доля 0…1 по currentTime анимации, расх — звук минус кольцо на последней сверке, мс }; кружок не играет — null */
export const clockRingProbe = () => { for (const f of probes) { const v = f(); if (v) return v } return null }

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

const r3 = v => String(Math.round(v * 1000) / 1000)

// ringRef — тот же элемент кольца, что у useSceneProgress (SceneCircleView); getAudio/timers/now — для тестов
export function useSceneClockRing({
  ringRef, scene, rate = 1, status, index, run = 0, at, mode = 'timer', enabled = false, trace = null,
  getAudio = getSceneAudioElement, timers = globalThis, now = () => performance.now(),
}) {
  const s = useRef({ anims: null, steps: false, rate: 1, paused: false, last: null, liveAt: 0, err: null, total: 0, prev: { status: 'idle', index: 0, run: -1 } })
  const live = useRef(null)
  useEffect(() => { live.current = { scene, rate, mode, at, trace } }, [scene, rate, mode, at, trace])

  useEffect(() => {
    const el = ringRef.current
    if (!enabled || !el) return undefined
    const st = s.current, say = m => live.current.trace?.(`кольцо: ${m}`)
    const plan = planMediaMs(live.current.scene)
    const tl = ringTimeline(plan)
    st.total = tl.total
    const each = fn => { for (const a of st.anims ?? []) { try { fn(a) } catch { /* анимация уже снята */ } } }
    const go = a => { if (a.playState !== 'finished') a.play() } // доехавшую анимацию play() перемотал бы в начало
    const pos = () => { const t = st.anims?.[0]?.currentTime; return typeof t === 'number' ? Math.min(tl.total, Math.max(0, t)) : 0 }
    const drop = v => { each(a => a.cancel()); st.anims = null; st.last = null; st.err = null; st.rate = 1; st.paused = false; setRingValue(el, v) }
    const hold = (on, why) => { if (st.paused === on) return; st.paused = on; each(a => (on ? a.pause() : go(a))); say(`${on ? 'пауза' : 'идёт дальше'} — ${why}`) }
    const prev = st.prev
    st.prev = { status, index, run }

    if (status === 'idle') { drop(0); return undefined }
    if (status === 'ended') {
      if (!st.anims) { setRingValue(el, 1); return undefined } // доиграла без анимации (нет WAAPI, перемонтирование) — сразу полное
      const e = ringEnd(pos(), tl.total)
      say(`ended на ${r3(pos() / tl.total)} → ${e.finish ? 'сразу в конец' : (e.rate === st.rate ? `доедет сама за ${Math.round(e.left)} мс` : `доводка ${Math.round(e.left)} мс за 200 мс (скорость ${e.rate.toFixed(1)}×)`)}`)
      if (st.paused) { st.paused = false; each(go) }
      if (e.finish) each(a => a.finish()); else if (e.rate !== st.rate) { st.rate = e.rate; each(a => a.updatePlaybackRate(e.rate)) } // остаток ≤ 200 мс доедет сам
      el.dataset.progress = '1'
      return undefined
    }
    if (status !== 'playing') { if (st.anims) hold(true, `статус ${status}`); return undefined }
    // Новый проход: после idle / конца, повтор с первой реплики (в том числе перезапуск сорванной первой реплики)
    const fresh = prev.status === 'idle' || prev.status === 'ended' || (index === 0 && prev.status === 'playing' && (prev.index > 0 || prev.run !== run))
    if (fresh) { if (st.anims) say('новый проход: с нуля, ждём первый звук'); drop(0); st.steps = false } else if (st.anims && (prev.status !== 'playing' || index < prev.index || (index === prev.index && run !== prev.run))) {
      // Реплика пошла заново (продолжение после паузы, перезапуск): кольцо — в её начало и ждёт звук
      const to = tl.starts[index] ?? 0
      st.last = null; st.paused = true
      each(a => { a.pause(); a.currentTime = to })
      say(`реплика ${index + 1} заново → кольцо в её начало (${r3(to / tl.total)}), ждём звук`)
    }
    st.liveAt = now()
    const audio = live.current.mode === 'audio' ? getAudio() : null
    let lastT = -1, id = 0
    const check = () => {
      const n = now(), C = live.current
      let obs
      if (audio) {
        const ct = audio.currentTime ?? 0
        obs = { index, live: audio.paused === false && !audio.muted && !String(audio.src ?? '').startsWith('data:') && ct > 0 && ct !== lastT, frac: audioFrac(audio, plan[index]) }
        lastT = ct
      } else {
        obs = { index, live: true, frac: (n - (typeof C.at === 'number' ? C.at : n)) / lineDurationMs(C.scene, C.scene?.timeline?.[index], { rate: C.rate }) }
      }
      const ok = soundUsable(obs, st.last)
      const sound = ok ? soundPos(tl, plan, index, obs.frac) : null
      if (ok) { st.liveAt = n; st.last = { index, frac: obs.frac } }
      if (st.steps) { if (ok) setRingValue(el, sound / tl.total) } // нет WAAPI (старый браузер): кольцо ступенями по часам звука
      else if (!st.anims) {
        if (ok) { // первый звук прохода: одна анимация на весь проход, с того места, где звук уже есть
          const made = []
          const start = (typeof document !== 'undefined' && typeof document.timeline?.currentTime === 'number' ? document.timeline.currentTime : n) - sound + START_LAG_MS
          animateRing(el, 0, [{ to: 1, ms: tl.total }], { animate: (node, kf, o) => { const a = node.animate(kf, { ...o, fill: 'both' }); try { a.startTime = start } catch { /* стартует сама кадром позже */ } made.push(a); return a } })
          if (made.length) st.anims = made; else st.steps = true
          say(`анимация создана: T=${tl.total} мс (файлы [${plan.join(',')}] + стыки), звук на ${Math.round(sound)} мс, старт кольца через ${Math.max(0, Math.round(START_LAG_MS - sound))} мс${made.length ? '' : ' — WAAPI нет, кольцо ступенями'}`)
        }
      } else if (ok) {
        hold(false, 'звук идёт')
        const err = sound - pos(), r = ringFix(err, st.rate)
        st.err = Math.round(err)
        if (r !== st.rate) { st.rate = r; each(a => a.updatePlaybackRate(r)); say(`скорость ${r}× — звук ${Math.round(sound)} мс, кольцо ${Math.round(sound - err)} мс, расхождение ${Math.round(err)} мс`) }
      } else if (n - st.liveAt > STALL_MS) hold(true, `звука нет ${Math.round(n - st.liveAt)} мс`)
      id = timers.setTimeout(check, audio && !st.steps && (!st.anims || st.paused) ? WAIT_MS : POLL_MS) // ждём звук — чаще; идёт — редко
    }
    check()
    return () => timers.clearTimeout(id)
  }, [enabled, status, index, run, ringRef]) // eslint-disable-line react-hooks/exhaustive-deps -- getAudio/timers/now — инъекции тестов; сцена и режим читаются из live

  useEffect(() => {
    if (!enabled) return undefined
    const st = s.current
    const mine = () => { const t = st.anims?.[0]?.currentTime; return st.anims && st.total > 0 ? { p: Math.round(Math.min(1, Math.max(0, (typeof t === 'number' ? t : 0) / st.total)) * 1000) / 1000, расх: st.err ?? null } : null }
    probes.add(mine)
    return () => { probes.delete(mine); for (const a of st.anims ?? []) { try { a.cancel() } catch { /* уже снята */ } } st.anims = null }
  }, [enabled])
}
