import { describe, it, expect } from 'vitest'
import { createWordListener, RU_SETTLE_MS } from './wordLaneListen.js'
import { PASS_PHRASES } from '../../../pitrace/intro/introPass.js'

// Игра-знакомство, ответ голосом «не знаю» (владелец 2026-12-31: «это не кнопка, фраза должна быть "не знаю"»): слушатель русской
// модели узнаёт фразу и сообщает pass — это не попадание и не промах. Обычная игра (без опции pass) фразу не знает вовсе.
function rig({ pass = PASS_PHRASES, targets = ['кошка', 'собака'] } = {}) {
  let t = 0, id = 0
  const timers = new Map(), sessions = [], seen = []
  const listen = async (model, grammar, cb) => { const s = { cb, grammar, stopped: 0 }; sessions.push(s); cb.onReady?.(); return { stop() { s.stopped++ }, cancel() {} } }
  const l = createWordListener({
    targets, lang: 'ru', pass, listen, runtime: { getModel: () => 'M', snapshot: () => ({}) }, onChange: s => seen.push(s), now: () => t,
    setTimer: (fn, ms) => { timers.set(++id, { fn, at: t + ms }); return id }, clearTimer: k => timers.delete(k),
  })
  const advance = ms => { t += ms; for (const [k, x] of [...timers]) if (x.at <= t) { timers.delete(k); x.fn() } }
  return { l, sessions, seen, advance, last: () => seen.at(-1), cur: () => sessions.at(-1) }
}
const flush = () => new Promise(r => setTimeout(r, 0))
const words = g => JSON.stringify(g)

describe('слушатель: «не знаю» в игре-знакомстве', () => {
  it('фразы «не знаю / не помню / дальше» добавлены в словарь распознавания только при опции pass', async () => {
    const on = rig(); on.l.start(); await flush()
    for (const w of ['не', 'знаю', 'помню', 'дальше']) expect(words(on.cur().grammar)).toContain(w)
    const off = rig({ pass: null }); off.l.start(); await flush()
    for (const w of ['знаю', 'помню', 'дальше']) expect(words(off.cur().grammar)).not.toContain(w)
    on.l.dispose(); off.l.dispose()
  })
  it('сказал «не знаю» — счётчик pass вырос на 1, попаданий и промахов нет; заход закрывается, следующее слово слушает свежий', async () => {
    const r = rig(); r.l.start(); await flush()
    const before = r.last()
    r.cur().cb.onPartial('не знаю')
    expect(r.last().pass).toBe((before?.pass ?? 0) + 1); expect(r.last().seq).toEqual([]); expect(r.last().misses ?? 0).toBe(before?.misses ?? 0)
    expect(r.cur().stopped).toBe(1)
    r.cur().cb.onResult('не знаю', { words: [] }) // итог того же захода второй раз не считается
    expect(r.last().pass).toBe(1)
    r.advance(300); await flush()
    expect(r.sessions.length).toBeGreaterThanOrEqual(2)
    r.cur().cb.onPartial('собака'); r.advance(RU_SETTLE_MS)
    expect(r.last().seq).toEqual([1]); expect(r.last().pass).toBe(1)
    r.l.dispose()
  })
  it('в той же фразе назван перевод — это ответ, а не «не знаю»; без опции pass фраза ничего не значит', async () => {
    const r = rig(); r.l.start(); await flush()
    r.cur().cb.onResult('не знаю кошка', { words: [] }); r.advance(RU_SETTLE_MS)
    expect(r.last().pass ?? 0).toBe(0); expect(r.last().seq).toEqual([0])
    const off = rig({ pass: null }); off.l.start(); await flush()
    off.cur().cb.onResult('не знаю', { words: [] }); off.advance(RU_SETTLE_MS)
    expect(off.seen.some(s => s.pass)).toBe(false)
    r.l.dispose(); off.l.dispose()
  })
})
