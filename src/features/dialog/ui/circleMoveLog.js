import { clog } from './chatLog.js'
import { subscribeSceneTrace, sceneTraceLines } from '../../scene/v2/sceneTrace.js'

// Трассер ДВИЖЕНИЙ кружка Пита в чате (владелец 2026-12-25: «добавь логирование поведения кружка, чтобы трассер отслеживал все его движения и состояния — увидишь, как он дёргается»).
// Что происходит с кружком, уже пишет трасса сцены (тап → раскрыть / свернуть / пропущен, «кружок дорос», смена статуса, авто-сворачивание) — circleLog.js переносит её
// в журнал чата. Здесь к этим событиям добавляется ГЕОМЕТРИЯ, строками `circ`:
//  · «место» — на каждое событие: кружок [x, y, ширина, высота], строка его сообщения, лента { scrollTop, scrollHeight, clientHeight }, высота видимой области
//    (visualViewport), виден ли кружок целиком, его transform (из style — вычисленный стиль не читается);
//  · «движение» — раскрытие и сворачивание покадрово (длительность анимации + 400 мс): число кадров и самый длинный кадр, t:центрY/ширина/scrollTop (через кадр) одной строкой по окончании, «до» и «после»,
//    и найденные скачки: шаг назад по ходу, сдвиг после того как кружок встал, смена scrollTop или высоты ленты во время анимации;
//  · «лента сама» — scrollTop ленты изменился не от пальца, пока кружок раскрыт или летит.
// Геометрия читается только в моменты событий и во время этих коротких анимаций (постоянного цикла нет); чтение — в начале кадра, до записи стилей; кольцо не трогается.
export const MOVE_TAIL_MS = 400
const ANIM_MS = 300 // полёт кружка слоем поверх ленты (scene.css .playerSceneCircle[data-overlay])
const FINGER_MS = 1500 // после касания лента может доезжать по инерции — это «от пальца»
const r0 = v => Math.round(v)
const box = r => (r ? [r0(r.left), r0(r.top), r0(r.width), r0(r.height)] : null)

/** Снимок места кружка: { к, строка, лента, окно, виден, tr } — все числа округлены */
export function circlePlace(el, win = globalThis) {
  if (!el?.getBoundingClientRect) return null
  const r = el.getBoundingClientRect(), feed = el.closest?.('.playerFeed'), f = feed?.getBoundingClientRect?.()
  const vh = win.visualViewport?.height ?? win.innerHeight ?? 0
  const top = Math.max(0, f?.top ?? 0), bottom = Math.min(vh, f?.bottom ?? vh)
  const seen = r.bottom <= top || r.top >= bottom ? 'нет' : r.top >= top - 0.5 && r.bottom <= bottom + 0.5 ? 'целиком' : 'частично'
  return {
    к: box(r), строка: box(el.closest?.('.playerMsgRow')?.getBoundingClientRect?.()),
    лента: feed ? { top: r0(feed.scrollTop), sh: feed.scrollHeight, ch: feed.clientHeight, y: [r0(top), r0(bottom)] } : null,
    окно: r0(vh), виден: seen, tr: el.style?.transform || '',
  }
}

/** Скачки в покадровой записи [{ t, y, w, st, sh }]: шаг назад по ходу > 2 px, сдвиг > 2 px после остановки (после animMs + 60), смена scrollTop / высоты ленты */
export function moveJumps(frames, animMs = ANIM_MS) {
  const out = []
  if (frames.length < 3) return out
  const dirY = Math.sign(frames.at(-1).y - frames[0].y), dirW = Math.sign(frames.at(-1).w - frames[0].w)
  for (let i = 1; i < frames.length; i++) {
    const a = frames[i - 1], b = frames[i], dy = b.y - a.y, dw = b.w - a.w
    if (b.st !== a.st) out.push(`+${b.t}: scrollTop ${a.st}→${b.st}`)
    if (b.sh !== a.sh) out.push(`+${b.t}: высота ленты ${a.sh}→${b.sh}`)
    if (b.t > animMs + 60) { if (Math.abs(dy) > 2 || Math.abs(dw) > 2) out.push(`+${b.t}: уже стоял, сдвиг y ${r0(dy)} / размер ${r0(dw)}`) }
    else if ((dirY && Math.sign(dy) === -dirY && Math.abs(dy) > 2) || (dirW && Math.sign(dw) === -dirW && Math.abs(dw) > 2)) out.push(`+${b.t}: назад по ходу y ${r0(dy)} / размер ${r0(dw)}`)
  }
  return out
}

/** Включить трассер движений кружка в чате; возвращает stop(). deps — для тестов */
export function startCircleMoveLog({
  log = clog, subscribe = subscribeSceneTrace, lastLine = () => sceneTraceLines().at(-1), doc = globalThis.document, win = globalThis,
  raf = cb => requestAnimationFrame(cb), caf = id => cancelAnimationFrame(id), now = () => performance.now(),
} = {}) {
  let el = null, feed = null, rec = null, frame = 0, fingerAt = -Infinity, finger = false, lastTop = null
  const place = () => JSON.stringify(circlePlace(el, win))
  const onDown = e => { const c = e.target?.closest?.('.dlgChatRoot .playerSceneCircle'); if (c) el = c }
  const touch = on => () => { finger = on; fingerAt = now() }
  const onWheel = () => { fingerAt = now() }
  const active = () => !!rec || !!el?.hasAttribute?.('data-expanded')
  const onScroll = () => {
    const top = feed?.scrollTop ?? 0, was = lastTop
    lastTop = top
    if (was == null || top === was || !active() || finger || now() - fingerAt < FINGER_MS) return
    log('circ', `лента сама: scrollTop ${r0(was)} → ${r0(top)} (${top > was ? '+' : ''}${r0(top - was)}) не от пальца, кружок ${rec ? `летит (${rec.what})` : 'раскрыт'}`)
  }
  const watch = () => { // лента кружка: слушатель прокрутки ставится один раз, при первом событии кружка
    const f = el?.closest?.('.playerFeed') ?? null
    if (f === feed) return
    feed?.removeEventListener('scroll', onScroll)
    feed = f; lastTop = f?.scrollTop ?? null
    feed?.addEventListener('scroll', onScroll, { passive: true })
  }
  const finish = () => {
    if (!rec) return
    const r = rec
    rec = null
    const jumps = moveJumps(r.frames)
    log('circ', `движение (${r.what}): до ${r.before} → после ${place()}; кадров ${r.n ?? 0}, самый длинный ${r.longest ?? 0} мс; кадры (через один) t:y/ширина/scrollTop [${r.frames.map(f => `${f.t}:${f.y}/${f.w}/${f.st}`).join(' ')}]; скачки: ${jumps.length ? jumps.join('; ') : 'нет'}`)
  }
  const tick = () => {
    frame = 0
    if (!rec || !el?.isConnected) { finish(); return }
    const t = r0(now() - rec.t0)
    rec.n = (rec.n ?? 0) + 1
    rec.longest = Math.max(rec.longest ?? 0, t - (rec.lastT ?? t)); rec.lastT = t // кадры считаются все, а геометрия читается через кадр: чтение не должно само стоить плавности
    if (rec.n % 2 === 0 && t < ANIM_MS + MOVE_TAIL_MS) { frame = raf(tick); return }
    const b = el.getBoundingClientRect()
    rec.frames.push({ t, y: r0((b.top + b.height / 2) * 10) / 10, w: r0(b.width * 10) / 10, st: r0(feed?.scrollTop ?? 0), sh: feed?.scrollHeight ?? 0 })
    if (t >= ANIM_MS + MOVE_TAIL_MS) finish(); else frame = raf(tick)
  }
  const record = what => { // «до» читается сразу: трасса пишет строку до смены состояния, стили ещё прежние
    finish()
    rec = { what, t0: now(), before: place(), frames: [] }
    if (!frame) frame = raf(tick)
  }
  const off = subscribe(() => {
    const line = String(lastLine() ?? '').replace(/^\[[\d.]+\]\s*/, '')
    const opens = /тап \(.*→ раскрыть/.test(line), closes = /свернуть: /.test(line) && !line.includes('(уже свёрнут)')
    if (!opens && !closes && !/тап \(|состояние: |кружок дорос|авто-сворачивание/.test(line)) return
    if (!el?.isConnected) el = doc?.querySelector?.('.dlgChatRoot .playerSceneCircle[data-expanded]') ?? doc?.querySelector?.('.dlgChatRoot .playerSceneCircle[data-status="playing"]') ?? el
    if (!el) return
    watch()
    if (opens) record('раскрытие')
    else if (closes) record(`сворачивание — ${line.split('свернуть: ')[1] ?? ''}`)
    else log('circ', `место (${line.replace(/^#\d+ /, '').slice(0, 60)}): ${place()}`)
  })
  const offs = [['pointerdown', onDown, true], ['touchstart', touch(true), true], ['touchend', touch(false), true], ['touchcancel', touch(false), true], ['wheel', onWheel, true]]
  for (const [ev, fn, cap] of offs) doc?.addEventListener?.(ev, fn, { capture: cap, passive: true })
  return () => { off(); if (frame) caf(frame); rec = null; feed?.removeEventListener('scroll', onScroll); for (const [ev, fn, cap] of offs) doc?.removeEventListener?.(ev, fn, { capture: cap }) }
}
