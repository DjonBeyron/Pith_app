import { describe, it, expect } from 'vitest'
import { backToChatAudio } from './chatAudioBack.js'

const spy = () => {
  const calls = [], logs = []; let reset = null
  return { calls, logs, reset: res => reset?.(res), deps: { end: () => calls.push('end'), shut: (w, o) => { calls.push(`shut:${w}`); reset = o?.onReset }, preload: o => calls.push(`preload:${JSON.stringify(o)}`), log: (k, d) => logs.push([k, d]), audio: () => 'сессия auto; контексты: нет контекстов', ctxState: () => null } }
}

describe('возврат в чат из игры', () => {
  it('в касании: звук игры закрыт → микрофон закрыт по-настоящему → созданы только элементы <audio>; AudioContext звуков в этом касании НЕ создаётся (иначе iPhone не сбросит сессию записи — тихий вывод)', () => {
    const s = spy()
    backToChatAudio('пауза', { deps: s.deps })
    expect(s.calls).toEqual(['end', 'shut:пауза', 'preload:{"context":false}'])
  })
  it('без касания звуки не создаются (вне жеста iPhone их не разрешит), микрофон всё равно закрыт', () => {
    const s = spy()
    backToChatAudio('сама', { byTap: false, deps: s.deps })
    expect(s.calls).toEqual(['end', 'shut:сама'])
  })
  it('сбой одного шага не мешает остальным', () => {
    const s = spy()
    backToChatAudio('x', { deps: { ...s.deps, end: () => { throw new Error('нет') } } })
    expect(s.calls).toEqual(['shut:x', 'preload:{"context":false}'])
  })
  it('журнал чата: состояние звука в момент выхода, чем созданы звуки, и итог сброса сессии, когда контексты закрылись', () => {
    const s = spy()
    backToChatAudio('репетиция на паузе', { deps: s.deps })
    expect(s.logs.map(l => l[0])).toEqual(['audio', 'audio'])
    expect(s.logs[0][1]).toMatchObject({ выход: 'репетиция на паузе', касание: true, до: 'сессия auto; контексты: нет контекстов' })
    expect(s.logs[1][1].звуки).toContain('AudioContext не создан')
    s.reset({ closed: 3, kinds: ['game', 'sounds', 'capture'], ms: 41, timedOut: 0 })
    expect(s.logs[2][1]).toMatchObject({ сброс: 'закрыто контекстов 3 (game, sounds, capture) за 41 мс', ctxЗвуков: null })
    s.reset(null)
    expect(s.logs[3][1].сброс).toBe('не делался (идёт игра)')
  })
  it('сбой журнала выходу не мешает', () => {
    const s = spy()
    backToChatAudio('x', { deps: { ...s.deps, log: () => { throw new Error('нет') } } })
    expect(s.calls).toEqual(['end', 'shut:x', 'preload:{"context":false}'])
  })
})
