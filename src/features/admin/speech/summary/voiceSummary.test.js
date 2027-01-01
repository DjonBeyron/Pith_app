import { describe, it, expect, vi } from 'vitest'
import { voiceSections, voiceTotal, summaryLine } from './voiceSummary.js'
import { voiceSection } from './voiceSummaryRun.js'
import { voiceNeedOf, voiceNeedAll } from '../useVoiceNeed.js'
import { CAT_LINES } from '../../../player/modules/rotate-phone/wordLaneCatLines.js'
import { wordKey } from '../../../../shared/lib/wordAudio/wordKey.js'
import { ruKey } from '../../../pitrace/plan/racePlanReady.js'

// Сводка «Что не озвучено» (Админка → «Голос», первый блок): один счёт на всё, что слышит ученик, по разделам.
const voicedCat = (skip = []) => Object.fromEntries(CAT_LINES.filter(l => !skip.includes(l.id)).map(l => [l.id, { text: l.text, tts: l.tts, url: `u/${l.id}`, duration: 2 }]))
const libOf = keys => new Map(keys.map(k => [k, { url: `w/${k}` }]))
const ladder = [{ word: 'cat', translation: 'кошка', level: 'A0' }, { word: 'water', translation: 'вода', level: 'A1' }]
const bundle = (over = {}) => ({ cat: voicedCat(), lib: libOf([wordKey('cat'), ruKey('кошка'), wordKey('water'), ruKey('вода')]), deps: null, ladder, posts: [], finals: [], ...over })
const byId = (b, id) => voiceSections(b).find(s => s.id === id)

describe('сводка «Что не озвучено»', () => {
  it('разделы идут по пути ученика: знакомство (лента, игра, после игры, слова лесенки) → «Встряхни память» → посты → финалы', () => {
    const list = voiceSections(bundle())
    expect(list.map(s => s.id)).toEqual(['intro-feed', 'intro-game', 'intro-after', 'ladder', 'race-pit', 'race-mia', 'race-words', 'posts', 'finals'])
    expect(list.slice(0, 4).every(s => s.group === 'Знакомство')).toBe(true); expect(list.map(s => s.open?.block ?? s.open?.sub ?? null)).toEqual(['rv-intro-feed', 'rv-intro-game', 'rv-intro-after', 'launch', 'race-voice', 'mia-voice', null, 'posts', null])
    for (const s of list) { expect(s.title).toBeTruthy(); expect(s.where).toBeTruthy(); expect(s.done + s.need).toBe(s.total); if (!s.open) expect(s.path ?? s.id).toBeTruthy() }
    expect(byId(bundle(), 'intro-feed').total).toBe(7); expect(byId(bundle(), 'intro-game').total).toBe(5); expect(byId(bundle(), 'intro-after').total).toBe(18)
  })
  it('всё озвучено — одна зелёная строка; недостающее в трёх разделах — сумма и счёт по каждому', () => {
    const ok = bundle({ deps: { modules: [] }, posts: [], finals: [] }); expect(voiceTotal(voiceSections(ok))).toEqual({ need: 0, stale: 0, unknown: 0 }); expect(summaryLine(voiceSections(ok))).toBe('Всё озвучено ✓')
    expect(summaryLine(voiceSections(bundle({ posts: null })))).toBe('Часть разделов не прочиталась — открой список') // данные не прочитались — «всё озвучено» не пишем
    const b = bundle({ cat: voicedCat(['intro_invite_hi', 'intro_story_3', 'intro_story_4a']), lib: libOf([wordKey('cat'), ruKey('кошка'), wordKey('water')]) })
    expect(byId(b, 'intro-feed')).toMatchObject({ need: 1, done: 6, lines: ['intro_invite_hi'] }); expect(byId(b, 'intro-after')).toMatchObject({ need: 2, done: 16 })
    expect(byId(b, 'ladder')).toMatchObject({ need: 1, total: 4, words: [{ key: ruKey('вода'), text: 'вода' }] })
    expect(voiceTotal(voiceSections(b)).need).toBe(4); expect(summaryLine(voiceSections(b))).toBe('Не озвучено: 4')
  })
  it('устаревшая реплика (текст изменили после записи) считается недостающей и помечена', () => {
    const cat = voicedCat(); cat.intro_done = { ...cat.intro_done, text: 'Старый текст' }
    expect(byId(bundle({ cat }), 'intro-game')).toMatchObject({ need: 1, stale: 1, lines: ['intro_done'] }); expect(summaryLine(voiceSections(bundle({ cat })))).toBe('Не озвучено: 1 (из них текст изменён — 1)')
  })
  it('счётчик вкладки «Голос» — та же сумма; реплики гонки считаются прежним правилом (Пит + Мия)', () => {
    const cat = voicedCat(['race_start', 'intro_pass'])
    const b = bundle({ cat }), list = voiceSections(b)
    expect(voiceNeedAll(b).total).toBe(voiceTotal(list).need); expect(voiceNeedAll(b).text).toContain('Знакомство → первая игра: 1')
    expect(byId(b, 'race-pit').need + byId(b, 'race-mia').need).toBe(voiceNeedOf(cat).total)
    expect(voiceNeedAll(bundle()).total).toBe(0)
  })
  it('фразы и смыслы плана игры считает таблица Пита: число пришло — раздел есть и входит в сумму; вкладку ещё не открывали — раздела нет', () => {
    expect(byId(bundle(), 'race-plan')).toBeUndefined()
    const b = bundle({ racePlan: { total: 12, done: 9 } })
    expect(byId(b, 'race-plan')).toMatchObject({ need: 3, done: 9, total: 12, open: { block: 'race-voice' }, lines: [], words: [] })
    expect(voiceSections(b).map(s => s.id).indexOf('race-plan')).toBe(voiceSections(b).map(s => s.id).indexOf('race-mia') + 1)
    expect(voiceTotal(voiceSections(b)).need).toBe(3); expect(voiceNeedAll(b).total).toBe(3)
  })
  it('лесенка не настроена — раздел не врёт «всё озвучено»: слов 0 и подсказка открыть раздел; посты-черновики не считаются', () => {
    expect(byId(bundle({ ladder: [] }), 'ladder')).toMatchObject({ total: 0, need: 0, open: { sub: 'launch' } })
    const slide = (en, ru) => ({ type: 'pairs', rows: [{ en, ru }] })
    const posts = [{ id: 'p1', published: true, slides: [slide('hello there', 'привет')] }, { id: 'p2', published: false, slides: [slide('draft phrase', 'черновик')] }]
    const s = byId(bundle({ posts }), 'posts')
    expect(s.total).toBeGreaterThan(0); expect(s.words.some(w => /draft|черновик/.test(w.text))).toBe(false); expect(s.open).toEqual({ sub: 'posts' })
  })
})

describe('«Озвучить недостающие» раздела', () => {
  const sec = { id: 'x', lines: ['intro_done', 'intro_pass'], words: [{ key: 'k1', text: 'cat' }, { key: 'k2', text: 'кошка' }] }
  it('реплики уходят в озвучку Пита одним вызовом, слова — в общую библиотеку слов; шаги видны', async () => {
    const voiceLines = vi.fn(async () => ({ failed: {} })), generate = vi.fn(async () => ({ url: 'x' })), borrow = vi.fn(), onStep = vi.fn()
    const r = await voiceSection(sec, { voiceLines, generate, borrow, onStep })
    expect(voiceLines).toHaveBeenCalledTimes(1); expect(voiceLines.mock.calls[0][0].ids).toEqual(['intro_done', 'intro_pass'])
    expect(generate.mock.calls.map(c => c.slice(0, 2))).toEqual([['k1', 'cat'], ['k2', 'кошка']])
    expect(r).toEqual({ failed: {} }); expect(borrow).not.toHaveBeenCalled(); expect(onStep).toHaveBeenCalledWith('кошка')
  })
  it('сбой на одном слове не обрывает остальные; кончились кредиты — вопрос о займе и повтор ТОЛЬКО упавшего', async () => {
    let n = 0
    const generate = vi.fn(async key => { if (key === 'k1' && !n++) throw new Error('Кончились кредиты ElevenLabs Пита') })
    const borrow = vi.fn(async (mine, retry) => retry(Object.keys(mine)))
    const r = await voiceSection(sec, { voiceLines: vi.fn(async () => ({ failed: {} })), generate, borrow })
    expect(borrow).toHaveBeenCalledTimes(1); expect(borrow.mock.calls[0][0]).toEqual({ k1: 'Кончились кредиты ElevenLabs Пита' }); expect(borrow.mock.calls[0][2]).toEqual({ own: 'pit' })
    expect(generate.mock.calls.map(c => c[0])).toEqual(['k1', 'k2', 'k1']); expect(r.failed).toEqual({})
  })
})
