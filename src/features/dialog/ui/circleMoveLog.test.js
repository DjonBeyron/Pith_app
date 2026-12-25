import { describe, it, expect } from 'vitest'
import { circlePlace, moveJumps, startCircleMoveLog } from './circleMoveLog.js'

const rect = (left, top, width, height) => ({ left, top, width, height, right: left + width, bottom: top + height })
const feedEl = (top = 0) => ({ scrollTop: top, scrollHeight: 1410, clientHeight: 673, getBoundingClientRect: () => rect(0, 52, 375, 673), addEventListener() {}, removeEventListener() {} })
const circle = (r, feed = feedEl()) => ({ isConnected: true, style: { transform: '' }, getBoundingClientRect: () => r.box, hasAttribute: () => false, closest: s => (s === '.playerFeed' ? feed : s === '.playerMsgRow' ? { getBoundingClientRect: () => rect(10, r.box.top - 5, 355, 198) } : null) })
const win = { innerHeight: 812 }

describe('трассер движений кружка', () => {
  it('место: прямоугольники, прокрутка ленты и «виден целиком / частично / нет»', () => {
    const p = circlePlace(circle({ box: rect(13, 364, 188, 188) }, feedEl(18)), win)
    expect(p).toMatchObject({ к: [13, 364, 188, 188], строка: [10, 359, 355, 198], лента: { top: 18, sh: 1410, ch: 673, y: [52, 725] }, окно: 812, виден: 'целиком', tr: '' })
    expect(circlePlace(circle({ box: rect(13, -42, 188, 188) }), win).виден).toBe('частично')
    expect(circlePlace(circle({ box: rect(13, 631, 188, 188) }), win).виден).toBe('частично')
    expect(circlePlace(circle({ box: rect(13, 800, 188, 188) }), win).виден).toBe('нет')
    expect(circlePlace(null, win)).toBe(null)
  })

  it('скачки: шаг назад по ходу, сдвиг после остановки, смена scrollTop и высоты ленты; ровный ход — пусто', () => {
    const smooth = [0, 40, 80, 120, 160, 200, 240, 300, 400, 600].map((t, i) => ({ t, y: 669 - Math.min(i, 6) * 5, w: 188 + Math.min(i, 6) * 23, st: 0, sh: 760 }))
    expect(moveJumps(smooth)).toEqual([])
    const back = smooth.map((f, i) => (i === 3 ? { ...f, w: f.w - 40 } : f))
    expect(moveJumps(back).some(j => j.includes('назад по ходу'))).toBe(true)
    const late = smooth.map((f, i) => (i === 9 ? { ...f, y: f.y - 30 } : f))
    expect(moveJumps(late)).toEqual(['+600: уже стоял, сдвиг y -30 / размер 0'])
    const scroll = smooth.map((f, i) => (i >= 4 ? { ...f, st: 12, sh: 902 } : f))
    expect(moveJumps(scroll)).toEqual(['+160: scrollTop 0→12', '+160: высота ленты 760→902'])
  })

  it('раскрытие пишется покадрово одной строкой, прочие события — строкой «место»; чужая трасса не пишется', () => {
    const out = [], frames = []
    let fire = null, last = '', t = 0, w = 188
    const el = circle({ get box() { return rect(13, 575, w, w) } })
    const doc = { addEventListener: (ev, fn) => { if (ev === 'pointerdown') fn({ target: { closest: () => el } }) }, removeEventListener() {}, querySelector: () => el }
    const stop = startCircleMoveLog({ log: (k, d) => out.push(`${k} ${d}`), subscribe: fn => { fire = fn; return () => { fire = null } }, lastLine: () => last, doc, win, raf: cb => { frames.push(cb); return frames.length }, caf() {}, now: () => t })
    const say = line => { last = `[1.00] ${line}`; fire() }
    say('режиссёр: чужая строка')
    expect(out).toEqual([])
    say('#1 тап (первый) → раскрыть: 188→327 px')
    for (t = 16; frames.length && t < 900; t += 80) { w = Math.min(327, 188 + t); frames.shift()() }
    expect(out.length).toBe(1)
    expect(out[0]).toMatch(/^circ движение \(раскрытие\): до \{"к":\[13,575,188,188\].*→ после \{"к":\[13,575,327,327\].*кадров \d+, самый длинный 80 мс; кадры \(через один\) t:y\/ширина\/scrollTop \[16:.*скачки: нет$/)
    say('#1 состояние: playing 1/1 audio run=1')
    expect(out[1]).toMatch(/^circ место \(состояние: playing 1\/1 audio run=1\): \{"к":/)
    say('#1 свернуть: авто после конца сцены (уже свёрнут)')
    expect(out.length).toBe(2)
    stop()
    expect(fire).toBe(null)
  })
})
