import { describe, it, expect, vi } from 'vitest'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { flowView, feedView, isExisting, needsReady, storyOf } from './introFlow.js'
import { INTRO_SLIDE_ID, SLIDES_BEFORE, introModule, withIntroSlide, coachText, slideView } from './feed/introFeed.js'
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
  it('слайд Пита: приглашение (первое и повторное) — «Играем» и ссылка «Не сейчас»; реплики говорит сцена (feed/introScene.js)', () => {
    expect(slideView('invite')).toEqual({ main: INTRO_TEXTS.play, link: INTRO_TEXTS.later })
    expect(slideView('again')).toEqual({ main: INTRO_TEXTS.play, link: INTRO_TEXTS.later })
  })
  it('слайд после «позже»: вернуться можно и зачем; одна кнопка «Сыграть сейчас»', () => {
    expect(INTRO_TEXTS.declined).toMatch(/Вернуться можно в любой момент/); expect(INTRO_TEXTS.declined).toMatch(/уровень/); expect(slideView('later')).toEqual({ main: 'Сыграть сейчас', link: null })
    expect(INTRO_TEXTS.aborted).toMatch(/Игра не закончена/); expect(INTRO_TEXTS.aborted).toMatch(/Вернуться можно/); expect(INTRO_TEXTS.plate).toBe('Пит ждёт: сыграем?')
  })
  it('слайд встаёт сразу после третьего просмотренного ролика; якоря нет в списке — четвёртым; без якоря лента как была', () => {
    const list = ['a', 'b', 'c', 'd', 'e'].map(id => ({ id })), mod = introModule({ variant: 'invite' })
    expect(withIntroSlide(list, 'c', mod).map(m => m.id)).toEqual(['a', 'b', 'c', INTRO_SLIDE_ID, 'd', 'e'])
    expect(withIntroSlide(list, 'e', mod).map(m => m.id)).toEqual(['a', 'b', 'c', 'd', 'e', INTRO_SLIDE_ID])
    expect(withIntroSlide(list, 'zzz', mod).map(m => m.id)).toEqual(['a', 'b', 'c', INTRO_SLIDE_ID, 'd', 'e'])
    expect(withIntroSlide(list, null, mod)).toBe(list); expect(withIntroSlide(list, 'c', null)).toBe(list); expect(SLIDES_BEFORE).toBe(3)
    expect(mod).toMatchObject({ isIntro: true, lessonIds: [], wordTranslations: [] })
  })
  it('первые три ролика: по одной подсказке, по нарастающей; дальше подсказок нет', () => {
    expect(coachText(0)).toBe(INTRO_TEXTS.coach[0]); expect(coachText(0, true)).toBe(INTRO_TEXTS.coach[0])
    expect(coachText(1)).toMatch(/Тапни по шарикам/); expect(coachText(1, true)).toBeNull() // фразу открыл — подсказка ушла
    expect(coachText(2, true)).toMatch(/Тапни слово/); expect(coachText(2, false)).toBe(INTRO_TEXTS.coachOpenFirst)
    expect(coachText(3)).toBeNull(); expect(coachText(-1)).toBeNull()
  })
  it('что видно в ленте: тихий режим и слайд до ответа; после «позже» — слайд-объяснение и плашка; сыграно — ничего', () => {
    const fresh = introVisit(emptyIntro(), T0)
    const f0 = flowView({ state: fresh, ready: OK, existing: false, now: T0 })
    expect(feedView({ flow: f0, state: fresh, existing: false })).toEqual({ warm: true, slide: 'invite', plate: false })
    const no = markDeclined(markOffered(fresh, T0), T0), f1 = flowView({ state: no, ready: OK, existing: false, now: T0 })
    expect(feedView({ flow: f1, state: no, existing: false, later: true })).toEqual({ warm: false, slide: 'later', plate: true })
    expect(feedView({ flow: f1, state: no, existing: false })).toEqual({ warm: false, slide: null, plate: true }) // новая сессия в тот же день: только плашка
    const f2 = flowView({ state: no, ready: OK, existing: false, now: T0 + DAY })
    expect(feedView({ flow: f2, state: no, existing: false })).toEqual({ warm: false, slide: 'again', plate: false }) // на следующий день — слайд снова
    const three = markDeclined(markDeclined(no, T0), T0), f3 = flowView({ state: three, ready: OK, existing: false, now: T0 + 9 * DAY })
    expect(feedView({ flow: f3, state: three, existing: false })).toEqual({ warm: false, slide: null, plate: false }) // дальше — только вручную
    expect(feedView({ flow: f3, state: three, existing: false, later: true })).toMatchObject({ slide: 'later', plate: true }) // в сессии третьего отказа плашка ещё есть
    expect(feedView({ flow: f1, state: no, existing: true, later: false }).plate).toBe(false) // начал учиться — плашки нет
    const done = markDone(markPlayed(fresh, { mode: 'tap' }, T0), T0)
    expect(feedView({ flow: flowView({ state: done, ready: OK, existing: false, now: T0 }), state: done, existing: false, later: true })).toEqual({ warm: false, slide: null, plate: false })
    expect(feedView({ flow: flowView({ state: no, ready: { ok: false }, existing: false, now: T0 }), state: no, existing: false })).toMatchObject({ slide: null }) // игра не собирается
  })
  it('рассказ: четыре фразы + фраза про слова по фактически положенным', () => {
    const few = storyOf({ seeded: ['you', 'where'], total: 2 })
    expect(few.lines.slice(0, 4)).toEqual(INTRO_TEXTS.story)
    expect(few.lines[4]).toContain('you, where')
    expect(few.says).toHaveLength(5); expect(few.says[0]).toEqual(['intro_story_1a', 'intro_story_1b']); expect(few.says[4]).toEqual(['intro_story_few', 'intro_story_few_b']) // голос — по репликам каталога; слова-ошибки голосом не перечисляются
    expect(storyOf({ seeded: ['a', 'b', 'c', 'd'], total: 6 }).says[4]).toEqual(['intro_story_many_a', 'intro_story_many_b']); expect(storyOf({ seeded: [], total: 0 }).says[4]).toEqual(['intro_story_none_a', 'intro_story_none_b'])
    expect(storyOf({ seeded: [], total: 2, ownOnly: true }).says[4]).toEqual(['intro_story_own_a', 'intro_story_own_b']); expect(storyOf({ seeded: [], total: 3 }).says).toHaveLength(4)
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
    expect(shell).toContain('introLock={intro.lock} intro={intro.feed}')
    expect(shell).toContain('navLocked={navLocked}')
    expect(shell).toContain('force: intro.memoryForce')
  })
  it('замок ленты: нет входа в модуль, проверок слов, «Ловли», игр и подсказок по поведению', () => {
    expect(feed).toContain('onLearn={introLock ? null :')
    expect(feed).toContain('recall={introLock ? null : recall}')
    expect(feed).toContain('catchFeed={introLock ? null : catchFeed}')
    expect(feed).toContain('enabled={feedActive && !introLock}')
    expect(feed).toContain('quiet: introLock })'); expect(read('../feed/useFeedHints.js')).toContain('behaviorOn && !quiet ? activeIdx : -1')
    expect(feed).toContain('useIntroFeed(intro, videoModules, useFeedPosts(videoModules, visible))'); expect(read('./feed/useIntroFeed.js')).toContain('const base = warm ? videos : mixed') // постов в тихом режиме нет
    expect(shell).toContain("feedActive={tab === 'feed' && !intro.lock}") // вопросы Пита (бюджет) в тихом режиме молчат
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

describe('feedHeld — лента спит под знакомством', () => {
  it('слой игры, окно итога и рассказ в «Моей памяти» держат ленту спящей; без них — нет', async () => {
    const { feedHeld } = await import('./introFlow.js')
    expect(feedHeld({ overlay: true })).toBe(true); expect(feedHeld({ result: true })).toBe(true); expect(feedHeld({ inStory: true })).toBe(true)
    expect(feedHeld({})).toBe(false); expect(feedHeld()).toBe(false)
  })
  it('оболочка: лента видна, только когда открыта её вкладка и знакомство её не держит', async () => {
    const { readFileSync } = await import('node:fs')
    const shell = readFileSync(new URL('../../app/ShellV2.jsx', import.meta.url), 'utf8'), hook = readFileSync(new URL('./useIntroFlow.js', import.meta.url), 'utf8')
    expect(shell).toContain('|| intro.feedHold'); expect(shell).toContain("visible={tab === 'feed' && !feedPaused}")
    expect(hook).toContain('feedHold: feedHeld({ overlay: !!overlay, result: !!result, inStory })')
  })
})
