import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import MemoryStory from './MemoryStory.jsx'
import { startStory } from './memoryStoryPlayer.js'
import { markMemoryStorySeen } from './memoryStoryFlag.js'
import { lineSchedule, paceMs } from './memoryStoryTiming.js'
import { memoryTabState } from './memoryTab.js'
import { MEMORY_STORY } from './memoryStoryText.js'
import { startVoicedStory, blessStoryVoice, resetStoryVoice, LINE_GAP_MS } from './memoryStoryVoice.js'

vi.mock('../../shared/lib/analytics/track.js', () => ({ track: vi.fn() }))

// Рассказ-знакомство (features/intro): тот же MemoryStory, но со своими строками, независимо от флага, без закрытия по фону
const store = {}
const intro = { lines: ['Раз.', 'Два-два.', 'Три-три-три.', 'Про слова.'], voiced: 3, cta: 'В ленту', audioUrl: null }

beforeEach(() => {
  for (const k of Object.keys(store)) delete store[k]
  vi.stubGlobal('localStorage', { getItem: k => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v) } })
  vi.useFakeTimers()
})
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals() })

describe('MemoryStory — рассказ-знакомство', () => {
  it('показывается со своими строками, даже если обычный рассказ уже видели', () => {
    markMemoryStorySeen()
    const html = renderToStaticMarkup(<MemoryStory open intro={intro} onDone={() => {}} />)
    expect(html).toContain('data-testid="intro-story"')
    expect(html).toContain('pitWin--sheet'); expect(html).toContain('pitWinBubble')
    expect(html).toContain('Раз.')
    expect(html).not.toContain(MEMORY_STORY.lines[0])
    expect(html).toContain('Дальше')
    expect(html).not.toContain('В ленту')
  })
  it('вкладка скрыта — рассказ не идёт', () => {
    expect(renderToStaticMarkup(<MemoryStory open={false} intro={intro} onDone={() => {}} />)).toBe('')
  })
  it('знакомство пройдено (skip) — обычный рассказ не показывается, даже без флага на устройстве', () => {
    expect(renderToStaticMarkup(<MemoryStory open skip onDone={() => {}} />)).toBe('')
    expect(renderToStaticMarkup(<MemoryStory open onDone={() => {}} />)).toContain(MEMORY_STORY.lines[0]) // обычный пользователь — как раньше
  })
})

describe('startStory — рассказ-знакомство', () => {
  const { lines } = intro
  it('без озвучки идёт текстом в темпе чтения (без зажима 12–22 с)', () => {
    const onLine = vi.fn(); const onEnd = vi.fn()
    const total = paceMs(lines)
    startStory({ lines, audioUrl: null, onLine, onEnd, totalMs: total, voiced: 3 })
    const sched = lineSchedule(lines, total)
    vi.advanceTimersByTime(sched[3].at)
    expect(onLine).toHaveBeenLastCalledWith(3)
    expect(onEnd).not.toHaveBeenCalled()
    vi.advanceTimersByTime(sched[3].dur)
    expect(onEnd).toHaveBeenCalledTimes(1)
  })
  it('«Дальше» листает по одной фразе; на последней — конец', () => {
    const onLine = vi.fn(); const onEnd = vi.fn()
    const p = startStory({ lines, audioUrl: null, onLine, onEnd, totalMs: paceMs(lines), voiced: 3 })
    vi.advanceTimersByTime(0)
    p.next(); vi.advanceTimersByTime(0)
    expect(onLine).toHaveBeenLastCalledWith(1)
    p.next(); vi.advanceTimersByTime(0)
    expect(onLine).toHaveBeenLastCalledWith(2)
    expect(onEnd).not.toHaveBeenCalled()
    p.next(); vi.advanceTimersByTime(0)
    expect(onLine).toHaveBeenLastCalledWith(3)
    p.next()
    expect(onEnd).toHaveBeenCalledTimes(1)
    onLine.mockClear()
    vi.advanceTimersByTime(120000)
    expect(onLine).not.toHaveBeenCalled()
    expect(onEnd).toHaveBeenCalledTimes(1)
  })
  it('после «Дальше» остальные фразы идут сами в темпе чтения', () => {
    const onLine = vi.fn(); const onEnd = vi.fn()
    const p = startStory({ lines, audioUrl: null, onLine, onEnd, totalMs: paceMs(lines), voiced: 3 })
    vi.advanceTimersByTime(0)
    p.next()
    vi.advanceTimersByTime(paceMs(lines.slice(1)))
    expect(onLine).toHaveBeenLastCalledWith(3)
    expect(onEnd).toHaveBeenCalledTimes(1)
  })
  it('с озвучкой: файл делят первые три фразы, фраза про слова идёт текстом после него; конец файла рассказ не обрывает', () => {
    const a = { duration: 0, pause: vi.fn(), play: vi.fn(() => Promise.resolve()) }
    const onLine = vi.fn(); const onEnd = vi.fn()
    startStory({ lines, audioUrl: 'x.mp3', onLine, onEnd, createAudio: () => a, totalMs: paceMs(lines), voiced: 3 })
    a.duration = 6; a.onloadedmetadata()
    const head = lineSchedule(lines.slice(0, 3), 6000)
    vi.advanceTimersByTime(head[2].at)
    expect(onLine).toHaveBeenLastCalledWith(2)
    vi.advanceTimersByTime(6000 - head[2].at)
    expect(onLine).toHaveBeenLastCalledWith(3)
    a.onended()
    expect(onEnd).not.toHaveBeenCalled()
    vi.advanceTimersByTime(paceMs(lines.slice(3)))
    expect(onEnd).toHaveBeenCalledTimes(1)
  })
  it('«Дальше» во время озвучки снимает звук', () => {
    const a = { duration: 0, pause: vi.fn(), play: vi.fn(() => Promise.resolve()) }
    const p = startStory({ lines, audioUrl: 'x.mp3', onLine: () => {}, onEnd: () => {}, createAudio: () => a, voiced: 3 })
    p.next()
    expect(a.pause).toHaveBeenCalled()
  })
})

describe('вкладка «Память» в знакомстве', () => {
  it('force: видна даже без слов и до загрузки данных; мерцание — по прежнему правилу', () => {
    expect(memoryTabState({ hasWords: false, fresh: false, tapped: false, loaded: true })).toBe('hidden')
    expect(memoryTabState({ hasWords: false, fresh: false, tapped: true, loaded: true, force: true })).toBe('normal')
    expect(memoryTabState({ hasWords: false, fresh: false, tapped: false, loaded: false, force: true })).toBe('blink')
  })
})

describe('startVoicedStory — голос рассказа по репликам', () => {
  beforeEach(() => { vi.useFakeTimers(); resetStoryVoice() })
  afterEach(() => { vi.useRealTimers(); resetStoryVoice() })
  const fake = () => { const a = { src: '', plays: [], paused: false, play() { a.plays.push(a.src); a.paused = false; return Promise.resolve() }, pause() { a.paused = true } }; return a }
  const L = ['Первая.', 'Вторая.', 'Третья.']
  it('строка с голосом играет свои файлы подряд и после паузы ведёт к следующей; строка без голоса идёт текстом в темпе чтения', () => {
    const a = fake(), onLine = vi.fn(), onEnd = vi.fn()
    startVoicedStory({ lines: L, voice: [['u1', 'u2'], null, ['u3']], onLine, onEnd, createAudio: () => a })
    expect(onLine).toHaveBeenLastCalledWith(0); expect(a.plays).toEqual(['u1'])
    a.onended(); expect(a.plays).toEqual(['u1', 'u2']); expect(onLine).toHaveBeenCalledTimes(1)
    a.onended(); vi.advanceTimersByTime(LINE_GAP_MS - 1); expect(onLine).toHaveBeenCalledTimes(1)
    vi.advanceTimersByTime(1); expect(onLine).toHaveBeenLastCalledWith(1); expect(a.plays).toHaveLength(2) // вторая — без звука
    vi.advanceTimersByTime(paceMs([L[1]])); expect(onLine).toHaveBeenLastCalledWith(2); expect(a.plays.at(-1)).toBe('u3')
    a.onended(); vi.advanceTimersByTime(LINE_GAP_MS); expect(onEnd).toHaveBeenCalledTimes(1)
  })
  it('«Дальше»: звук текущей строки останавливается, следующая выходит сразу и со своим голосом; на последней — конец', () => {
    const a = fake(), onLine = vi.fn(), onEnd = vi.fn()
    const p = startVoicedStory({ lines: L, voice: [['u1'], ['u2'], null], onLine, onEnd, createAudio: () => a })
    p.next(); expect(a.paused).toBe(false); expect(a.plays).toEqual(['u1', 'u2']); expect(onLine).toHaveBeenLastCalledWith(1)
    p.next(); expect(a.paused).toBe(true); expect(onLine).toHaveBeenLastCalledWith(2)
    p.next(); expect(onEnd).toHaveBeenCalledTimes(1)
    vi.advanceTimersByTime(60000); expect(onEnd).toHaveBeenCalledTimes(1); expect(onLine).toHaveBeenCalledTimes(3)
  })
  it('файл не загрузился или браузер не дал звук — строка идёт текстом; stop() снимает звук и таймеры', async () => {
    const a = fake(), onLine = vi.fn(), onEnd = vi.fn()
    a.play = () => Promise.reject(new Error('NotAllowedError'))
    const p = startVoicedStory({ lines: L.slice(0, 2), voice: [['u1'], ['u2']], onLine, onEnd, createAudio: () => a })
    await Promise.resolve(); await Promise.resolve()
    vi.advanceTimersByTime(paceMs([L[0]])); expect(onLine).toHaveBeenLastCalledWith(1)
    p.stop(); vi.advanceTimersByTime(60000); expect(onEnd).not.toHaveBeenCalled(); expect(a.paused).toBe(true)
  })
  it('элемент, открытый жестом (blessStoryVoice из «Далее»), играет реплики — новый не создаётся', () => {
    const a = fake(), made = vi.fn(() => fake())
    blessStoryVoice(() => a); expect(a.plays).toHaveLength(1)
    startVoicedStory({ lines: L.slice(0, 1), voice: [['u1']], onLine: () => {}, onEnd: () => {}, createAudio: made })
    expect(made).not.toHaveBeenCalled(); expect(a.plays.at(-1)).toBe('u1')
  })
})
