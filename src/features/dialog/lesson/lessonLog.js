// Журнал репетиции с Питом (владелец 2026-12-11: «несинхронно укатываются-выкатываются пилюли и будто дёргание»). Свой, отдельный от журнала сцены (тот сбрасывается при входе в кафе):
// копится в памяти, уходит в GitHub файлом `pithy-lesson-<время>.txt` (кнопка 📤 в репетиции, только админ). Что пишем: каждый ход ленты (belt) — что уезжает и что приезжает,
// старт и конец CSS-анимаций ленты (нити, прошлые пилюли, новые), по кадрам — пропуски кадров и расхождение этих анимаций между собой, что менялось на экране ВО ВРЕМЯ хода ленты
// (перерисовки, смена фазы, реплики Пита), и общие лаги экрана (dialogLag). Чистый модуль без React; кадры считает только пока едет лента.
import { dialogHeader } from '../ui/dialogLog.js'

export const MAX_LINES = 1500, BELT_WATCH_MS = 1300, BELT_NAMES = ['plsnBelt', 'plsnIn', 'plsnOut']
let lines = []
let t0 = Date.now()

export function llogReset(info = {}) { lines = []; t0 = Date.now(); llog('start', info) }

export function llog(kind, data = null) {
  let text = ''
  try { text = data == null ? '' : typeof data === 'string' ? data : JSON.stringify(data) } catch { text = String(data) }
  lines.push(`${String(Date.now() - t0).padStart(7, ' ')} ms  ${String(kind).padEnd(5)} ${text}`)
  if (lines.length > MAX_LINES) lines.shift()
}

export function lessonJournal(at = new Date()) {
  const stamp = at.toISOString().slice(0, 19).replace(/[:T]/g, '-')
  return { name: `pithy-lesson-${stamp}.txt`, text: `ЖУРНАЛ РЕПЕТИЦИИ С ПИТОМ\n${dialogHeader(at)}${lines.join('\n')}\n` }
}

export const lessonLogLines = () => lines.slice()

/** Коротко о состоянии урока для журнала: что на экране */
export const stateBrief = st => (st ? { belt: st.belt, lane: st.lane, phase: st.phase, at: st.at, fork: st.fork || undefined, quick: st.quick || undefined, picked: st.picked, pills: st.pills.map(p => `${p.en}${p.s ? ` [${p.s}]` : ''}`), old: st.old.length || undefined, oldTop: st.oldTop ? 1 : undefined, top: st.top ? `${st.top.shown ?? ''}/${st.top.tokens?.length ?? ''}` : undefined, sub: st.sub ? 1 : undefined } : null)

/** Что изменилось между двумя состояниями (ключи stateBrief) — одна строка журнала на перерисовку */
export function stateDiff(a, b) {
  const x = stateBrief(a) ?? {}, y = stateBrief(b) ?? {}
  const out = {}
  for (const k of new Set([...Object.keys(x), ...Object.keys(y)])) if (JSON.stringify(x[k]) !== JSON.stringify(y[k])) out[k] = y[k] ?? null
  return out
}

const animOf = el => (el?.getAnimations?.() ?? []).find(a => BELT_NAMES.includes(a.animationName)) ?? null
const r1 = n => Math.round(n * 10) / 10

/**
 * Следить за одним ходом ленты: root — корень репетиции (.plsn). Пишет в журнал старт (какие анимации есть и где они в этот момент) и итог: кадров, самый долгий кадр, кадров дольше 32 / 50 мс,
 * наибольшее расхождение анимаций между собой (мс их собственного времени и пиксели на экране между прошлыми и новыми пилюлями относительно ожидаемых 70 dvh), и момент, когда прошлые пилюли убраны из DOM.
 * → stop()
 */
export function watchBelt(root, belt, { log = llog, raf = globalThis.requestAnimationFrame, caf = globalThis.cancelAnimationFrame, now = () => performance.now(), watchMs = BELT_WATCH_MS } = {}) {
  if (!root || typeof raf !== 'function') return () => {}
  const q = s => root.querySelector(s)
  const parts = () => ({ threads: q('.plsnThreads'), old: q('.plsnPills--old'), neu: q('.plsnPills:not(.plsnPills--old)'), topOld: q('.plsnTop--old'), topNew: q('.plsnTop--in') })
  const begin = now()
  const first = parts()
  log('belt', { n: belt, start: Object.fromEntries(Object.entries(first).map(([k, el]) => { const a = animOf(el); return [k, el ? (a ? { t: r1(a.currentTime ?? -1), state: a.playState, pills: el.querySelectorAll('.plsnPill').length } : 'нет анимации') : 'нет'] })) })
  let id = 0, last = begin, frames = 0, worst = 0, over32 = 0, over50 = 0, spread = 0, spreadAt = 0, gapOff = 0, gapAt = 0, oldGone = -1, done = false
  const vh = (globalThis.innerHeight ?? 0) * 0.7
  const finish = why => {
    if (done) return
    done = true; caf?.(id)
    log('belt', { n: belt, end: why, ms: Math.round(now() - begin), frames, worst: Math.round(worst), over32, over50, animSpreadMs: r1(spread), animSpreadAt: Math.round(spreadAt), pxOff: r1(gapOff), pxOffAt: Math.round(gapAt), oldGoneAt: oldGone < 0 ? null : Math.round(oldGone) })
  }
  const tick = () => {
    const t = now(), d = t - last
    last = t; frames += 1
    if (d > worst) worst = d
    if (d > 32) over32 += 1
    if (d > 50) { over50 += 1; log('belt', { n: belt, slowFrame: Math.round(d), at: Math.round(t - begin) }) }
    const p = parts()
    const times = [p.threads, p.old, p.neu, p.topOld, p.topNew].map(animOf).filter(a => a && a.playState === 'running').map(a => Number(a.currentTime ?? 0))
    if (times.length > 1) { const s = Math.max(...times) - Math.min(...times); if (s > spread) { spread = s; spreadAt = t - begin } }
    if (p.old && p.neu) { // прошлые и новые едут одной лентой: расстояние между ними по вертикали должно всё время быть 70 dvh
      const off = Math.abs((p.neu.getBoundingClientRect().top - p.old.getBoundingClientRect().top) - vh)
      if (off > gapOff) { gapOff = off; gapAt = t - begin }
    } else if (!p.old && first.old && oldGone < 0) oldGone = t - begin
    if (t - begin >= watchMs) return finish('время')
    id = raf(tick)
  }
  id = raf(tick)
  return () => finish('прервано')
}

/** Слушать старт и конец анимаций ленты (и состояний пилюль) на корне репетиции → stop() */
export function watchAnims(root, { log = llog } = {}) {
  if (!root?.addEventListener) return () => {}
  const cls = el => String(el?.className?.baseVal ?? el?.className ?? '').split(' ').filter(c => c.startsWith('plsn')).join('.')
  const on = kind => e => { if (String(e.animationName).startsWith('plsn')) log('anim', `${kind} ${e.animationName} ${cls(e.target)}${kind === 'end' ? ` ${Math.round(e.elapsedTime * 1000)}мс` : ''}`) }
  const s = on('start'), e = on('end'), c = on('cancel')
  root.addEventListener('animationstart', s); root.addEventListener('animationend', e); root.addEventListener('animationcancel', c)
  return () => { root.removeEventListener('animationstart', s); root.removeEventListener('animationend', e); root.removeEventListener('animationcancel', c) }
}
