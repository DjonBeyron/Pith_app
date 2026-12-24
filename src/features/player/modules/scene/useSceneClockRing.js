import { useEffect, useRef } from 'react'
import { fallbackMs } from '../../../scene/v2/linePlayback.js'
import { knownDurationSec } from '../../../scene/v2/audioLine.js'
import { getSceneAudioElement } from '../../../scene/v2/sceneAudioUnlock.js'
import { setRingValue, animateRing } from './sceneRingHalves.js'
import { lineDurationMs } from './sceneProgressPlan.js'
import { ringTimeline, soundPos, ringRate, ringEnd, soundUsable, jointRate, STALL_MS } from './sceneClockRingModel.js'

// Кольцо кружка «по часам звука» — необязательный режим (SceneModule clockRing; кружок Пита в чате финала-диалога). В уроках кольцо ведёт
// useSceneProgress.js — там ничего не меняется. Схема (третья, владелец 2026-12-24: «кончик мигает, перерисуй систему»):
//  · ОДНА анимация на весь проход. Когда первый файл реально зазвучал, создаётся линейная анимация 0 → 1 длиной T = Σ длин файлов + стыки
//    (sceneClockRingModel.js) — по одному объекту Animation на каждую из двух половинок кольца, с общим временем старта. До конца прохода она
//    не пересоздаётся, не отменяется, и стиль из JS не пишется: прежняя схема меняла отрезок анимации каждые 200 мс — каждая замена на iPhone
//    могла дать кадр с другим углом (мигание кончика) и микрорывок;
//  · со звуком её сводит только скорость (updatePlaybackRate, 0,88…1,12): раз в SYNC_MS положение анимации сравнивается с положением звука
//    (Σ доигранных реплик и стыков + currentTime текущей); расхождение < 60 мс — скорость 1. На стыке реплик (звука нет) скорость 1 и кольцо идёт
//    само — стык заложен в T; звук стоит дольше STALL_MS — анимация на паузе до его возврата;
//  · 'ended' — доводка до 1 (остаток < 3 % — сразу, иначе за 200 мс); 'idle' и новый проход (повтор, перезапуск сорванной реплики) — 0 и новая анимация
//    с первого звука; пауза — анимация на паузе, продолжение — с начала реплики (режиссёр играет её заново).
// Половинки на transform остаются: их ведёт композитор, и кольцо не встаёт, когда главный поток занят сменой файла (0,2–0,4 с на iPhone);
// дуга SVG (stroke-dashoffset) рисуется главным потоком и стояла бы на каждом стыке. Часы опрашиваются в rAF только при status = 'playing'.
// На элементе кольца: data-progress — положение анимации, data-sound — положение звука (журнал чата, circleLog.js).
export const SYNC_MS = 250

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

// ringRef — тот же элемент кольца, что у useSceneProgress (SceneCircleView); getAudio/raf/now — для тестов
export function useSceneClockRing({
  ringRef, scene, rate = 1, status, index, run = 0, at, mode = 'timer', enabled = false, trace = null,
  getAudio = getSceneAudioElement, raf = cb => requestAnimationFrame(cb), caf = id => cancelAnimationFrame(id), now = () => performance.now(),
}) {
  const s = useRef({ anims: null, steps: false, rate: 1, paused: false, last: null, liveAt: 0, prev: { status: 'idle', index: 0, run: -1 } })
  const live = useRef(null)
  useEffect(() => { live.current = { scene, rate, mode, at, trace } }, [scene, rate, mode, at, trace])

  useEffect(() => {
    const el = ringRef.current
    if (!enabled || !el) return undefined
    const st = s.current, say = m => live.current.trace?.(`кольцо: ${m}`)
    const plan = planMediaMs(live.current.scene)
    const tl = ringTimeline(plan)
    const each = fn => { for (const a of st.anims ?? []) { try { fn(a) } catch { /* анимация уже снята */ } } }
    const go = a => { if (a.playState !== 'finished') a.play() } // доехавшую анимацию play() перемотал бы в начало
    const pos = () => { const t = st.anims?.[0]?.currentTime; return typeof t === 'number' ? Math.min(tl.total, Math.max(0, t)) : 0 }
    const drop = v => { each(a => a.cancel()); st.anims = null; st.last = null; st.rate = 1; st.paused = false; setRingValue(el, v) }
    // Скорость меняем редко: мелкую поправку к уже идущей подстройке (меньше 0,05) пропускаем — каждая смена на iPhone перезаводит анимацию на композиторе
    const setRate = (r, why) => { if (r === st.rate || (r !== 1 && st.rate !== 1 && Math.abs(r - st.rate) < 0.05)) return; st.rate = r; each(a => a.updatePlaybackRate(r)); say(`скорость ${r}× — ${why}`) }
    const hold = (on, why) => { if (st.paused === on) return; st.paused = on; each(a => (on ? a.pause() : go(a))); say(`${on ? 'пауза' : 'идёт дальше'} — ${why}`) }
    const prev = st.prev
    st.prev = { status, index, run }

    if (status === 'idle') { drop(0); return undefined }
    if (status === 'ended') {
      if (!st.anims) { setRingValue(el, 1); return undefined } // доиграла без анимации (нет WAAPI, перемонтирование) — сразу полное
      const e = ringEnd(pos(), tl.total)
      say(`ended на ${r3(pos() / tl.total)} → ${e.finish ? 'сразу в конец' : `доводка ${Math.round(e.left)} мс за 200 мс (скорость ${e.rate.toFixed(1)}×)`}`)
      if (st.paused) { st.paused = false; each(go) }
      if (e.finish) each(a => a.finish()); else { st.rate = e.rate; each(a => a.updatePlaybackRate(e.rate)) }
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
    let id = 0, lastT = -1, movedAt = -Infinity, lastSync = -Infinity
    const tick = () => {
      const n = now(), C = live.current
      let obs
      if (C.mode === 'audio') {
        const a = getAudio(), ct = a?.currentTime ?? 0
        if (ct !== lastT) { lastT = ct; movedAt = n }
        obs = { index, live: !!a && a.paused === false && ct > 0 && n - movedAt < 150, frac: audioFrac(a, plan[index]) }
      } else {
        obs = { index, live: true, frac: (n - (typeof C.at === 'number' ? C.at : n)) / lineDurationMs(C.scene, C.scene?.timeline?.[index], { rate: C.rate }) }
      }
      const ok = soundUsable(obs, st.last)
      const sound = ok ? soundPos(tl, plan, index, obs.frac) : null
      if (ok) { st.liveAt = n; st.last = { index, frac: obs.frac } }
      if (st.steps) { if (ok) setRingValue(el, sound / tl.total) } // нет WAAPI (старый браузер, тесты): кольцо ступенями по часам звука
      else if (!st.anims) {
        if (ok) { // первый звук прохода: одна анимация на весь проход, с того места, где звук уже есть
          const made = []
          const start = (typeof document !== 'undefined' && typeof document.timeline?.currentTime === 'number' ? document.timeline.currentTime : n) - sound
          animateRing(el, 0, [{ to: 1, ms: tl.total }], { animate: (node, kf, o) => { const a = node.animate(kf, { ...o, fill: 'both' }); try { a.startTime = start } catch { /* стартует сама кадром позже */ } made.push(a); return a } })
          if (made.length) st.anims = made; else st.steps = true
          lastSync = n
          say(`анимация создана: T=${tl.total} мс (файлы [${plan.join(',')}] + стыки), звук на ${Math.round(sound)} мс${made.length ? '' : ' — WAAPI нет, кольцо ступенями'}`)
        }
      } else if (n - lastSync >= SYNC_MS) {
        lastSync = n
        const p = pos()
        if (ok) {
          hold(false, 'звук идёт')
          setRate(ringRate(sound - p), `звук ${Math.round(sound)} мс, кольцо ${Math.round(p)} мс, расхождение ${Math.round(sound - p)} мс`)
          el.dataset.sound = r3(sound / tl.total)
        } else if (n - st.liveAt > STALL_MS) hold(true, `звука нет ${Math.round(n - st.liveAt)} мс`)
        else if (!st.paused) { const r = jointRate(tl, st.last?.index ?? index, p); setRate(r, r === 1 ? 'стык: звука нет, кольцо идёт само' : `стык длиннее закладки: кольцо ${Math.round(p)} мс уже в следующей реплике, а звука ещё нет`) }
        el.dataset.progress = r3(p / tl.total)
      }
      id = raf(tick)
    }
    id = raf(tick)
    return () => caf(id)
  }, [enabled, status, index, run, ringRef]) // eslint-disable-line react-hooks/exhaustive-deps -- getAudio/raf/caf/now — инъекции тестов; сцена и режим читаются из live на кадре

  useEffect(() => { const st = s.current; return () => { for (const a of st.anims ?? []) { try { a.cancel() } catch { /* уже снята */ } } st.anims = null } }, [])
}
