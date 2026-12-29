import { describe, it, expect, vi } from 'vitest'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { flowView, isExisting, needsReady, invitePrompt, storyOf } from './introFlow.js'
import { seedMistakes, seedWithin } from './introSeed.js'
import { emptyIntro, introVisit, markOffered, markDeclined, markPlayed, markDone, markAborted, markPlaying } from '../../shared/lib/intro/introState.js'
import { INTRO_TEXTS, MISTAKES_SEED_MAX } from '../../shared/lib/intro/introTexts.js'

const read = rel => readFileSync(fileURLToPath(new URL(rel, import.meta.url)), 'utf8')
const DAY = 86400000
const T0 = new Date(2026, 11, 29, 12, 0).getTime()
const OK = { ok: true }
const first = () => introVisit(emptyIntro(), T0)
const none = { invite: false, again: false, lock: false, story: false, manual: false, done: false }

describe('знакомство: кто действующий ученик', () => {
  it('память не загрузилась — не знаем (null)', () => expect(isExisting(null)).toBe(null))
  it('память не загрузилась (сбой) — знакомство не навязываем: считаем действующим', () => expect(isExisting(null, 0, true)).toBe(true))
  it('пустая память, ни фраз, ни уроков — новичок', () => expect(isExisting({ empty: true, phraseList: [], startedPhrases: [] }, 0)).toBe(false))
  it('слово в памяти, начатая фраза, закреплённая фраза или пройденный урок — действующий', () => {
    expect(isExisting({ empty: false, phraseList: [], startedPhrases: [] })).toBe(true)
    expect(isExisting({ empty: true, phraseList: [], startedPhrases: [{}] })).toBe(true)
    expect(isExisting({ empty: true, phraseList: [{}], startedPhrases: [] })).toBe(true)
    expect(isExisting({ empty: true, phraseList: [], startedPhrases: [] }, 1)).toBe(true)
  })
})

describe('знакомство: что видит человек (flowView)', () => {
  it('состояние ещё грузится — ничего', () => expect(flowView({ state: null, ready: OK, existing: false })).toEqual(none))
  it('первое посещение, игра собирается — приглашение и замок ленты', () => {
    expect(flowView({ state: first(), ready: OK, existing: false, now: T0 })).toMatchObject({ invite: true, again: false, lock: true, story: false })
  })
  it('пока не знаем, собирается ли игра, — замок уже стоит, приглашения нет', () => {
    expect(flowView({ state: first(), ready: null, existing: false, now: T0 })).toMatchObject({ invite: false, lock: true })
  })
  it('память ещё грузится: замок только на самом первом открытии на этом устройстве', () => {
    expect(flowView({ state: first(), existing: null, now: T0 })).toMatchObject({ invite: false, lock: true })
    expect(flowView({ state: { ...first(), visits: 2 }, existing: null, now: T0 }).lock).toBe(false)
    expect(flowView({ state: first(), existing: null, completed: 1, now: T0 }).lock).toBe(false)
    expect(flowView({ state: first(), existing: null, admin: true, now: T0 }).lock).toBe(false)
  })
  it('игра не собирается (нет сети, мало слов) — ни приглашения, ни замка', () => {
    expect(flowView({ state: first(), ready: { ok: false, why: 'few' }, existing: false, now: T0 })).toMatchObject({ invite: false, lock: false })
  })
  it('действующий ученик и админ — без приглашения и замка, вручную можно', () => {
    expect(flowView({ state: first(), ready: OK, existing: true, now: T0 })).toMatchObject({ invite: false, lock: false, manual: true })
    expect(flowView({ state: first(), ready: null, existing: false, admin: true, now: T0 })).toMatchObject({ invite: false, lock: false, manual: true })
  })
  it('«Не сейчас» снимает замок; в тот же день Пит больше не зовёт', () => {
    const s = markDeclined(markOffered(first(), T0), T0)
    expect(flowView({ state: s, ready: OK, existing: false, now: T0 + 3600000 })).toMatchObject({ invite: false, lock: false, manual: true })
  })
  it('на следующий день — повторное приглашение без замка; ещё через день — снова; потом только вручную', () => {
    const d1 = markDeclined(markOffered(first(), T0), T0)
    expect(flowView({ state: d1, ready: OK, existing: false, now: T0 + DAY })).toMatchObject({ invite: true, again: true, lock: false })
    const d2 = markDeclined(markOffered(d1, T0 + DAY), T0 + DAY)
    expect(flowView({ state: d2, ready: OK, existing: false, now: T0 + DAY + 3600000 }).invite).toBe(false)
    expect(flowView({ state: d2, ready: OK, existing: false, now: T0 + 2 * DAY })).toMatchObject({ invite: true, again: true, lock: false })
    const d3 = markDeclined(markOffered(d2, T0 + 2 * DAY), T0 + 2 * DAY)
    for (const days of [3, 10, 100]) expect(flowView({ state: d3, ready: OK, existing: false, now: T0 + days * DAY })).toMatchObject({ invite: false, lock: false, manual: true })
    expect(needsReady({ state: d3, existing: false, admin: false })).toBe(false) // слова модулей больше не грузим
  })
  it('игру бросили посреди — снова приглашение с замком (та же сессия)', () => {
    const s = markAborted(markPlaying(markOffered(first(), T0), T0))
    expect(flowView({ state: s, ready: OK, existing: false, now: T0 })).toMatchObject({ invite: true, lock: true })
  })
  it('игра сыграна, рассказ не досмотрен — только рассказ (ни приглашения, ни замка, ни ручного запуска)', () => {
    const s = markPlayed(first(), { mistakes: [] }, T0)
    expect(flowView({ state: s, ready: null, existing: null })).toEqual({ ...none, story: true })
    expect(flowView({ state: s, ready: OK, existing: true })).toEqual({ ...none, story: true })
  })
  it('знакомство пройдено — только done', () => {
    expect(flowView({ state: markDone(first(), T0), ready: OK, existing: false })).toEqual({ ...none, done: true })
  })
})

describe('знакомство: приглашение и рассказ', () => {
  it('первое приглашение — текст владельца, «Играем» / «Не сейчас», ответ Пита на отказ', () => {
    const p = invitePrompt(false)
    expect(p.text).toBe(INTRO_TEXTS.invite)
    expect(p.answers.map(a => a.label)).toEqual([INTRO_TEXTS.play, INTRO_TEXTS.later])
    expect(p.reply.later).toBe(INTRO_TEXTS.declined)
    expect(p.kind).toBe('intro')
  })
  it('повторное — другой текст и другой id', () => {
    expect(invitePrompt(true).text).toBe(INTRO_TEXTS.inviteAgain)
    expect(invitePrompt(true).id).not.toBe(invitePrompt(false).id)
  })
  it('рассказ: четыре фразы + фраза про слова по фактически положенным', () => {
    const few = storyOf({ seeded: ['you', 'where'], total: 2 })
    expect(few.lines.slice(0, 4)).toEqual(INTRO_TEXTS.story)
    expect(few.lines[4]).toContain('you, where')
    expect(few.voiced).toBe(4)
    expect(few.cta).toBe(INTRO_TEXTS.toFeed)
    expect(storyOf({ seeded: ['a', 'b', 'c', 'd'], total: 6 }).lines[4]).toBe(INTRO_TEXTS.mistakesMany)
    expect(storyOf({ seeded: [], total: 0 }).lines[4]).toBe(INTRO_TEXTS.mistakesNone)
  })
  it('ошибки были, но в память ничего не легло — Пит о словах молчит', () => {
    const s = storyOf({ seeded: [], total: 3 })
    expect(s.lines).toEqual(INTRO_TEXTS.story)
    expect(s.lines.join(' ')).not.toMatch(/положил|Ошибок в игре не было/)
  })
})

describe('знакомство: слова-ошибки в память', () => {
  const mk = n => Array.from({ length: n }, (_, i) => ({ word: `w${i}`, moduleId: `m${i}`, lessonId: `l${i}` }))
  it('кладёт самые трудные первыми, не больше лимита, с модулем', async () => {
    const seed = vi.fn(async () => ({ ok: true }))
    const r = await seedMistakes({ mistakes: mk(6) }, { seed })
    expect(seed).toHaveBeenCalledTimes(MISTAKES_SEED_MAX)
    expect(seed).toHaveBeenNthCalledWith(1, 'w0', 'm0')
    expect(r).toEqual({ words: ['w0', 'w1', 'w2', 'w3'], total: 6, failed: 0 })
  })
  it('сбой сети (null), отказ сервера и исключение — слово не считается положенным', async () => {
    const answers = [null, { ok: false, reason: 'word' }, { ok: true }]
    const seed = vi.fn(async w => { if (w === 'w3') throw new Error('net'); return answers.shift() })
    const r = await seedMistakes({ mistakes: mk(4) }, { seed })
    expect(r).toEqual({ words: ['w2'], total: 4, failed: 3 })
  })
  it('ошибок не было или итога нет — ничего не пишем', async () => {
    const seed = vi.fn()
    expect(await seedMistakes({ mistakes: [] }, { seed })).toEqual({ words: [], total: 0, failed: 0 })
    expect(await seedMistakes(null, { seed })).toEqual({ words: [], total: 0, failed: 0 })
    expect(seed).not.toHaveBeenCalled()
  })
  it('запись дольше ожидания — рассказ не ждёт и о словах молчит', async () => {
    vi.useFakeTimers()
    const slow = new Promise(() => {})
    const p = seedWithin(slow, 4000, 2)
    vi.advanceTimersByTime(4000)
    expect(await p).toEqual({ words: [], total: 2, failed: 0, late: true })
    expect(await seedWithin(Promise.resolve({ words: ['a'], total: 1, failed: 0 }), 4000, 1)).toEqual({ words: ['a'], total: 1, failed: 0 })
    vi.useRealTimers()
  })
})

describe('знакомство: связка с оболочкой (сторож по исходнику)', () => {
  const hook = read('./useIntroFlow.js').replace(/\/\/.*$/gm, '')
  const shell = read('../../app/ShellV2.jsx')
  const feed = read('../feed/FeedTab.jsx')
  it('игра и проверка «игра собирается» грузятся отдельными кусками', () => {
    expect(hook).toContain("import('../pitrace/intro/introReady.js')")
    expect(hook).not.toMatch(/^import .*pitrace\/intro\/intro(Ready|Plan|Ladder)/m)
    expect(read('./IntroHost.jsx')).toContain("import('../pitrace/intro/IntroOverlay.jsx')")
  })
  it('слова пишутся в память, как только известен счёт; рассказ собирается по фактически положенным', () => {
    expect(hook).toContain('seed.current = seedMistakes(outcome)')
    expect(hook).toContain('storyOf({ seeded: r.words, total: r.total, ownOnly })')
    expect(hook).toContain('introPatchResult({ seeded: r.words')
  })
  it('«В ленту»: обычный рассказ о «Памяти» помечен виденным, знакомство пройдено, вкладка «Уроки»', () => {
    expect(hook).toMatch(/markMemoryStorySeen\(\)[\s\S]*introDone\(\)[\s\S]*setTab\('feed'\)/)
  })
  it('пока идёт рассказ, вкладки не переключаются; замок ленты доходит до FeedTab', () => {
    expect(shell).toContain('if (!navLocked) setTabRaw(t)')
    expect(shell).toContain('introLock={intro.lock}')
    expect(shell).toContain('navLocked={navLocked}')
    expect(shell).toContain('force: intro.memoryForce')
  })
  it('замок ленты: нет входа в модуль, проверок слов, «Ловли», игр и подсказок по поведению', () => {
    expect(feed).toContain('onLearn={introLock ? null :')
    expect(feed).toContain('recall={introLock ? null : recall}')
    expect(feed).toContain('catchFeed={introLock ? null : catchFeed}')
    expect(feed).toContain('enabled={feedActive && !introLock}')
    expect(feed).toContain('!openModule && !introLock ? activeIdx : -1')
    expect(feed).toContain('if (openModule && !introLock)')
    expect(read('../feed/FeedSlide.jsx')).toContain('{!mod.previewOnly && onLearn && (')
  })
  it('события журнала знакомства: все шесть шагов', () => {
    const all = hook + read('./introEvents.js')
    for (const step of ['offered', 'declined', 'started', 'aborted', 'played', 'done']) expect(all).toContain(`trackIntro('${step}'`)
    expect(read('../../shared/lib/analytics/eventNames.js')).toContain("INTRO_GAME = 'intro_game'")
    expect(read('../../../supabase/migrations/20261228130000_intro_state.sql')).toContain("'intro_game'")
  })
})
