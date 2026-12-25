import { useEffect, useRef } from 'react'
import { fallbackMs } from '../../../scene/v2/linePlayback.js'
import { knownDurationSec } from '../../../scene/v2/audioLine.js'
import { getSceneAudioElement } from '../../../scene/v2/sceneAudioUnlock.js'
import { setRingValue, animateRing } from './sceneRingHalves.js'
import { lineDurationMs } from './sceneProgressPlan.js'
import { ringTimeline, soundPos, catchRate, catchMs, jointRate, ringEnd, soundUsable, STOP, BEHIND_MS, START_LAG_MS } from './sceneClockRingModel.js'

// Кольцо кружка «по часам звука» — необязательный режим (SceneModule clockRing; кружок Пита в чате финала-диалога). В уроках кольцо ведёт
// useSceneProgress.js — там ничего не меняется. Схема (пятая, владелец 2026-12-24: «гораздо лучше, но вижу скачок вперёд»):
//  · ОДНА анимация на весь проход, шкала — чистое время звука (T = Σ длин файлов, sceneClockRingModel.js). Создаётся, когда первый файл зазвучал;
//    дальше её ведёт композитор. Положение анимации из JS не двигается (кроме продолжения после паузы сцены — реплика играет заново);
//  · на стыке реплик кольцо не встаёт: идёт 1× (накат), опередило звук на 450 мс — ползёт 0,3×, звука нет 1,2 с — стоит. Звук вернулся —
//    опережение съедается замедлением 0,88× (на последней реплике скорость подбирается так, чтобы прийти в 1 ровно к концу файла), момент
//    схождения считается заранее — один setTimeout, потом снова 1×. Ускорений в обычном ходе нет;
//  · скорость ставится сеттером playbackRate (он сам сохраняет текущее положение), а не updatePlaybackRate, и анимации не задаётся startTime:
//    в журнале iPhone v3.3.583 первый updatePlaybackRate(1.15) сдвинул кольцо вперёд на ~470 мс = 0,15 × прошедшее время (скорость применилась
//    к старому времени старта). После каждой смены скорости следующая сверка проверяет, что положение не прыгнуло, и пишет в журнал, если прыгнуло;
//  · часы звука опрашивает таймер (не покадровый цикл): раз в POLL_MS, к концу файла и на стыке чаще; сама сверка — в одном кадре после таймера; стиль и атрибуты узлов кольца по ходу не пишутся и не читаются;
//  · 'ended' — остаток < 2 % сразу в конец; остановили, не доиграв (свернули повтор), — кольцо не доезжает, а гаснет (data-cut, scene.css); 'idle' и новый проход (повтор, перезапуск сорванной реплики) — 0 и новая анимация.
// Журналу чата (circleLog.js) положение отдаёт clockRingProbe() — из currentTime анимации.
export const POLL_MS = 500
export const JOINT_POLL_MS = 100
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

// ringRef — тот же элемент кольца, что у useSceneProgress (SceneCircleView); getAudio/timers/now/raf/caf — для тестов
export function useSceneClockRing({
  ringRef, scene, rate = 1, sound = true, status, index, run = 0, at, mode = 'timer', cut = false, enabled = false, trace = null,
  getAudio = getSceneAudioElement, timers = globalThis, now = () => performance.now(),
  raf = cb => requestAnimationFrame(cb), caf = id => cancelAnimationFrame(id),
}) {
  const s = useRef({ anims: null, delay: 0, steps: false, rate: 1, last: null, wasLive: false, fixing: false, chk: null, err: null, total: 0, prev: { status: 'idle', index: 0, run: -1 } })
  const live = useRef(null)
  useEffect(() => { live.current = { scene, rate, sound, mode, at, trace } }, [scene, rate, sound, mode, at, trace])

  useEffect(() => {
    const el = ringRef.current
    if (!enabled || !el) return undefined
    const st = s.current, say = m => live.current.trace?.(`кольцо: ${m}`)
    const plan = planMediaMs(live.current.scene)
    const tl = ringTimeline(plan)
    st.total = tl.total
    const each = fn => { for (const a of st.anims ?? []) { try { fn(a) } catch { /* анимация уже снята */ } } }
    const pos = () => { const t = st.anims?.[0]?.currentTime; return typeof t === 'number' ? Math.min(tl.total, Math.max(0, t - st.delay)) : 0 }
    const k = () => { const r = Number(live.current.rate); return r > 0 ? r : 1 } // скорость воспроизведения урока: звук идёт в k раз быстрее — и кольцо тоже
    const drop = v => { delete el.dataset.cut; each(a => a.cancel()); st.anims = null; st.last = null; st.err = null; st.chk = null; st.rate = 1; st.wasLive = false; st.fixing = false; setRingValue(el, v) }
    const setRate = (r, why) => {
      if (r === st.rate || !st.anims) return
      st.chk = { at: now(), pos: pos(), rate: r }
      st.rate = r
      each(a => { a.playbackRate = r * k() })
      say(`скорость ${r === STOP ? '0 (стоит)' : `${r}×`} — ${why}`)
    }
    const prev = st.prev
    st.prev = { status, index, run }

    if (status === 'idle') { drop(0); return undefined }
    if (status === 'ended') {
      if (!st.anims) { setRingValue(el, 1); return undefined } // доиграла без анимации (нет WAAPI, перемонтирование) — сразу полное
      const e = ringEnd(pos(), tl.total)
      if (e.finish) { say(`ended на ${r3(pos() / tl.total)} → сразу в конец`); each(a => a.finish()) }
      else if (st.last && st.last.sound + (now() - st.last.at) >= tl.total - 300) setRate(e.rate, `ended на ${r3(pos() / tl.total)}: звук доиграл, доводка ${Math.round(e.left)} мс`)
      else { el.dataset.cut = ''; setRate(STOP, `ended на ${r3(pos() / tl.total)}: остановлен, не доиграв (осталось ${Math.round(e.left)} мс) — кольцо гаснет`) } // не доводим до полного: кружок остановили
      el.dataset.progress = '1'
      return undefined
    }
    if (status !== 'playing') { setRate(STOP, `статус ${status}`); return undefined }
    // Новый проход: после idle / конца, повтор с первой реплики (в том числе перезапуск сорванной первой реплики)
    const fresh = prev.status === 'idle' || prev.status === 'ended' || (index === 0 && prev.status === 'playing' && (prev.index > 0 || prev.run !== run))
    if (fresh) { if (st.anims) say('новый проход: с нуля, ждём первый звук'); drop(0); st.steps = false } else if (st.anims && (prev.status !== 'playing' || index < prev.index || (index === prev.index && run !== prev.run))) {
      // Реплика пошла заново (продолжение после паузы сцены, перезапуск): кольцо — в её начало и ждёт звук. Единственное место, где положение ставится из JS
      const to = tl.starts[index] ?? 0
      setRate(STOP, `реплика ${index + 1} заново → кольцо в её начало (${r3(to / tl.total)}), ждём звук`)
      st.last = null; st.wasLive = false; st.chk = null
      each(a => { a.currentTime = to + st.delay })
    }
    if (index !== prev.index) st.wasLive = false // новая реплика: её звук должен «зазвучать» заново, даже если опрос не застал стык
    const audio = live.current.mode === 'audio' ? getAudio() : null
    const lineEnd = (tl.starts[index] ?? tl.total) + (plan[index] ?? 0)
    let lastT = -1, id = 0, frame = 0, fixId = 0
    const stopFix = () => { timers.clearTimeout(fixId); fixId = 0; st.fixing = false }
    // Звук пошёл: опережение ahead съедаем одной сменой скорости, момент схождения считаем заранее
    const steer = (ahead, p, sound, why) => {
      const lastLine = index === plan.length - 1
      const r = catchRate({ ahead, last: lastLine, ringLeft: tl.total - p, soundLeft: tl.total - sound })
      stopFix()
      setRate(r, `${why}: кольцо ${ahead >= 0 ? 'впереди' : 'позади'} звука на ${Math.abs(Math.round(ahead))} мс${r !== 1 && lastLine && r < 1 ? ', до конца файла' : ''}`)
      if (r === 1) return
      st.fixing = true
      const ms = catchMs(ahead, r)
      if (!(lastLine && r < 1) && Number.isFinite(ms)) fixId = timers.setTimeout(() => { fixId = 0; st.fixing = false; setRate(1, `сошлось по расчёту (за ${Math.round(ms)} мс)`) }, ms)
    }
    const check = () => {
      const n = now(), C = live.current
      let obs
      if (audio) {
        const ct = audio.currentTime ?? 0
        obs = { index, live: audio.paused === false && (!audio.muted || C.sound === false) && !String(audio.src ?? '').startsWith('data:') && ct > 0 && ct !== lastT, frac: audioFrac(audio, plan[index]) }
        lastT = ct
      } else {
        obs = { index, live: true, frac: (n - (typeof C.at === 'number' ? C.at : n)) / lineDurationMs(C.scene, C.scene?.timeline?.[index], { rate: C.rate }) }
      }
      const ok = soundUsable(obs, st.last)
      const sound = ok ? soundPos(tl, plan, index, obs.frac) : null
      if (st.steps) { if (ok) setRingValue(el, sound / tl.total) } // нет WAAPI (старый браузер): кольцо ступенями по часам звука
      else if (!st.anims) {
        if (ok) { // первый звук прохода: одна анимация на весь проход; startTime не трогаем — сдвиг старта задаётся задержкой
          const made = []
          st.delay = START_LAG_MS - sound
          animateRing(el, 0, [{ to: 1, ms: tl.total }], { animate: (node, kf, o) => { const a = node.animate(kf, { ...o, fill: 'both', delay: st.delay }); made.push(a); return a } })
          if (made.length) { st.anims = made; if (k() !== 1) each(a => { a.playbackRate = k() }) } else st.steps = true
          say(`анимация создана: T=${tl.total} мс (${plan.length === 1 ? 'один файл' : `файлы [${plan.join(',')}], без стыков`}), звук на ${Math.round(sound)} мс, старт кольца через ${Math.max(0, Math.round(st.delay))} мс${made.length ? '' : ' — WAAPI нет, кольцо ступенями'}`)
        }
      } else {
        const p = pos()
        if (st.chk) { // после смены скорости положение должно продолжиться без скачка
          const jump = p - (st.chk.pos + (n - st.chk.at) * st.chk.rate)
          if (Math.abs(jump) > 80 && p < tl.total) say(`ВНИМАНИЕ: после смены скорости на ${st.chk.rate}× положение прыгнуло на ${Math.round(jump)} мс (браузер)`)
          st.chk = null
        }
        if (ok) {
          const ahead = p - sound
          st.err = Math.round(-ahead)
          if (!st.wasLive) steer(ahead, p, sound, 'зазвучал')
          else if (!st.fixing && Math.abs(ahead) > BEHIND_MS) steer(ahead, p, sound, 'разошлись')
        } else if (st.last) { // стык: звук доиграл свою реплику и молчит
          if (st.fixing) stopFix()
          const est = Math.min(lineEndOf(st.last.index), st.last.sound + (n - st.last.at)), silent = n - st.last.at - (est - st.last.sound)
          const ahead = p - est, r = jointRate(ahead, silent, st.rate)
          setRate(r, r === STOP ? `звука нет ${Math.round(silent)} мс` : r === 1 ? 'стык: накат' : `стык: кольцо впереди звука на ${Math.round(ahead)} мс — ползок`)
        }
      }
      if (ok) st.last = { index, frac: obs.frac, sound, at: n }
      if (st.anims || st.steps) st.wasLive = ok
      const next = !audio ? POLL_MS : st.steps ? JOINT_POLL_MS : !st.anims || st.rate === STOP ? WAIT_MS : !ok ? JOINT_POLL_MS : Math.min(POLL_MS, Math.max(WAIT_MS, lineEnd - sound + 30))
      id = timers.setTimeout(sync, next)
    }
    const lineEndOf = i => (tl.starts[i] ?? tl.total) + (plan[i] ?? 0)
    // Сверка идёт в кадре (один rAF на опрос, не цикл): в колбэке таймера сразу после занятого потока currentTime анимации устаревшее — на длину простоя
    const sync = () => { frame = raf(() => { frame = 0; check() }) }
    sync()
    return () => { timers.clearTimeout(id); if (frame) caf(frame); stopFix() }
  }, [enabled, status, index, run, ringRef]) // eslint-disable-line react-hooks/exhaustive-deps -- getAudio/timers/now/raf/caf — инъекции тестов; сцена и режим читаются из live

  useEffect(() => { // cut — кружок сворачивают посреди повтора (SceneCircleView settle): кольцо гаснет сразу, не дожидаясь статуса ended
    const el = ringRef.current
    if (enabled && cut && el && s.current.anims?.[0]?.playState === 'running') el.dataset.cut = '' // доехавшее кольцо уходит обычным путём (scene.css, статус ended)
  }, [enabled, cut, ringRef])

  useEffect(() => {
    if (!enabled) return undefined
    const st = s.current
    const mine = () => { const t = st.anims?.[0]?.currentTime; return st.anims && st.total > 0 ? { p: Math.round(Math.min(1, Math.max(0, ((typeof t === 'number' ? t : 0) - st.delay) / st.total)) * 1000) / 1000, расх: st.err ?? null } : null }
    probes.add(mine)
    return () => { probes.delete(mine); for (const a of st.anims ?? []) { try { a.cancel() } catch { /* уже снята */ } } st.anims = null }
  }, [enabled])
}
