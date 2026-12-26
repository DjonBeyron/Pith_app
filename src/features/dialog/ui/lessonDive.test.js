import { describe, it, expect } from 'vitest'
import { watchDive } from './lessonDive.js'

describe('начало нырка Пита', () => {
  it('срабатывает один раз на data-pit="dive", прочие значения пропускает', () => {
    let fire = null, off = false
    class Obs { constructor(cb) { fire = cb } observe() {} disconnect() { off = true } }
    let calls = 0
    watchDive({}, () => calls++, Obs)
    const at = v => [{ target: { getAttribute: () => v } }]
    fire(at('up')); expect(calls).toBe(0)
    fire(at('dive')); fire(at('dive'))
    expect(calls).toBe(1)
    expect(off).toBe(true)
  })
})
