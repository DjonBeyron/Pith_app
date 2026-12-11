import { describe, it, expect } from 'vitest'
import { llog, llogReset, lessonJournal, lessonLogLines, stateDiff, watchBelt } from './lessonLog.js'

const st = o => ({ belt: 0, lane: 'none', phase: 'talk', at: 0, quick: false, picked: -1, pills: [], old: [], top: null, sub: '', ...o })

describe('журнал репетиции', () => {
  it('копит строки и отдаёт файлом pithy-lesson-…', () => {
    llogReset({ dialog: 'x' }); llog('ui', 'привет')
    expect(lessonLogLines().length).toBe(2)
    const j = lessonJournal(new Date('2026-12-11T10:00:00Z'))
    expect(j.name).toBe('pithy-lesson-2026-12-11-10-00-00.txt'); expect(j.text).toContain('ЖУРНАЛ РЕПЕТИЦИИ'); expect(j.text).toContain('привет')
  })
  it('stateDiff — только то, что изменилось', () => {
    expect(stateDiff(st(), st())).toEqual({})
    expect(stateDiff(st(), st({ belt: 1, lane: 'in', pills: [{ en: 'Hi', s: '' }] }))).toEqual({ belt: 1, lane: 'in', pills: ['Hi'] })
    expect(stateDiff(st({ pills: [{ en: 'Hi', s: '' }] }), st({ pills: [{ en: 'Hi', s: 'done' }] }))).toEqual({ pills: ['Hi [done]'] })
  })
  it('watchBelt: считает кадры хода ленты, долгий кадр и расхождение анимаций; пишет старт и итог', () => {
    const anim = (name, t) => ({ animationName: name, playState: 'running', currentTime: t })
    const el = (a, top) => ({ getAnimations: () => [a], querySelectorAll: () => [1, 2], getBoundingClientRect: () => ({ top }) })
    const th = anim('plsnBelt', 0), o = anim('plsnOut', 0), n = anim('plsnIn', 0)
    const root = { querySelector: s => (s === '.plsnThreads' ? el(th, 0) : s === '.plsnPills--old' ? el(o, 0) : el(n, 0)) }
    const out = []; let cb = null, now = 0
    const stop = watchBelt(root, 3, { log: (k, d) => out.push(d), raf: f => { cb = f; return 1 }, caf: () => {}, now: () => now, watchMs: 100 })
    now = 16; n.currentTime = 16; o.currentTime = 16; th.currentTime = 16; cb()
    now = 80; n.currentTime = 80; o.currentTime = 50; th.currentTime = 80; cb() // кадр 64 мс, прошлые пилюли отстали на 30 мс
    now = 120; cb()
    stop()
    expect(out[0].n).toBe(3); expect(out[0].start.old.pills).toBe(2)
    expect(out.some(d => d.slowFrame === 64)).toBe(true)
    const end = out.at(-1)
    expect(end).toMatchObject({ n: 3, end: 'время', frames: 3, worst: 64, over32: 2, over50: 1, animSpreadMs: 30 })
  })
})
