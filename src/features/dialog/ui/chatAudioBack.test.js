import { describe, it, expect } from 'vitest'
import { backToChatAudio } from './chatAudioBack.js'

const spy = () => { const calls = []; return { calls, deps: { end: () => calls.push('end'), shut: w => calls.push(`shut:${w}`), preload: () => calls.push('preload'), unlock: () => calls.push('unlock') } } }

describe('возврат в чат из игры', () => {
  it('в касании: звук игры закрыт → микрофон закрыт по-настоящему → звуки интерфейса созданы заново, строго в этом порядке', () => {
    const s = spy()
    backToChatAudio('пауза', { deps: s.deps })
    expect(s.calls).toEqual(['end', 'shut:пауза', 'preload', 'unlock'])
  })
  it('без касания звуки не создаются (вне жеста iPhone их не разрешит), микрофон всё равно закрыт', () => {
    const s = spy()
    backToChatAudio('сама', { byTap: false, deps: s.deps })
    expect(s.calls).toEqual(['end', 'shut:сама'])
  })
  it('сбой одного шага не мешает остальным', () => {
    const s = spy()
    backToChatAudio('x', { deps: { ...s.deps, end: () => { throw new Error('нет') } } })
    expect(s.calls).toEqual(['shut:x', 'preload', 'unlock'])
  })
})
