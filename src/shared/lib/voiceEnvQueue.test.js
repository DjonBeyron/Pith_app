import { describe, it, expect } from 'vitest'
import { requestVoiceEnv, voiceEnvOf, voiceEnvReadyAt, dropVoiceEnv, setVoiceEnv } from './voiceEnv.js'

// Очередь расчёта огибающих: по одному файлу за раз, срочный (кружок) — в голову
const lvOf = n => ({ hz: 40, levels: new Float32Array([n]) })
const flush = async () => { for (let i = 0; i < 20; i++) await Promise.resolve() }

describe('voiceEnv — очередь расчёта', () => {
  it('расчёты идут по одному; срочный обгоняет ждущие и ждёт только идущий; повторная просьба работу не дублирует', async () => {
    const order = [], gates = {}
    const compute = n => { order.push(n); return new Promise(r => { gates[n] = () => r(lvOf(n)) }) }
    const ask = (n, o = {}) => requestVoiceEnv([`q:${n}`], () => n, { compute, ...o })
    const p1 = ask(1), p2 = ask(2), p3 = ask(3)
    const p4 = ask(4, { urgent: true })
    expect(ask(3)).toBe(p3)
    await flush()
    expect(order).toEqual([1]) // второй не начат, пока идёт первый
    gates[1](); await p1; await flush()
    expect(order).toEqual([1, 4]) // срочный — сразу за идущим
    ask(3, { urgent: true }) // ждущий поднят в голову
    gates[4](); await p4; await flush()
    expect(order).toEqual([1, 4, 3])
    gates[3](); await p3; await flush(); gates[2](); await p2
    expect(order).toEqual([1, 4, 3, 2])
    expect(voiceEnvOf('q:4').levels[0]).toBe(4)
    expect(voiceEnvReadyAt(voiceEnvOf('q:4'))).toBeGreaterThanOrEqual(0)
    dropVoiceEnv(['q:1', 'q:2', 'q:3', 'q:4'])
  })
  it('готовая огибающая отдаётся сразу и ложится по новым адресам; keep() = false и сбой чтения — в список не кладётся, очередь идёт дальше', async () => {
    const lv = lvOf(7)
    setVoiceEnv(['r:url'], lv)
    expect(await requestVoiceEnv(['r:url', 'r:blob'], () => { throw new Error('не должно читаться') })).toBe(lv)
    expect(voiceEnvOf('r:blob')).toBe(lv)
    const compute = async n => lvOf(n)
    expect((await requestVoiceEnv(['r:gone'], () => 1, { compute, keep: () => false })).levels[0]).toBe(1)
    expect(voiceEnvOf('r:gone')).toBe(null)
    expect(await requestVoiceEnv(['r:bad'], () => Promise.reject(new Error('сеть')), { compute })).toBe(null)
    expect((await requestVoiceEnv(['r:next'], () => 2, { compute })).levels[0]).toBe(2)
    expect(voiceEnvReadyAt(null)).toBe(null)
    dropVoiceEnv(['r:url', 'r:blob', 'r:next'])
  })
})
