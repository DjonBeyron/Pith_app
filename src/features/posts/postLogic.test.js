import { describe, it, expect } from 'vitest'
import { normalizePost, normalizeSlide, emptySlide, parsePostJson, postJson, postRow, postKey, phrasesOf, statusOf, statusFlags, MAX_SLIDES } from './postModel.js'
import { gameOf, playItems, raceItems, voiceJobs, publishBlockers, audioOf, RACE_MIN, RACE_MAX } from './postCheck.js'
import { mixPosts, everyOf, postModule, visiblePosts, DEFAULT_EVERY } from './postFeedMix.js'
import { buildQuiz, startQuiz, pickOption, nextRound, quizResult, OPTIONS } from './postQuiz.js'
import { postPlan } from './postGamePlan.js'
import { POST_TEXTS, fill } from './postTexts.js'
import { POST_EXAMPLES } from '../admin/posts/postExamples.js'
import { sprintWords, catchWords } from '../pitrace/raceWords.js'
import { ruKey } from '../pitrace/plan/racePlanReady.js'

// Чистая логика постов ленты: модель, проверки (озвучка, игра, публикация), место в ленте, мини-игра, план настоящей игры.
const [PAIRS, PHOTO, FORMULA] = POST_EXAMPLES.map(normalizePost)
const voicedLib = (post, withRu = true) => new Map([...phrasesOf(post).map(p => [p.key, { url: `u/${p.key}` }]), ...(withRu ? raceItems(post).map(w => [ruKey(w.translation), { url: 'u/ru' }]) : [])])

describe('модель поста', () => {
  it('нормализация: неизвестные шаблоны отбрасываются, слайдов не больше пяти, строк не больше двух, у формулы всегда три части', () => {
    const p = normalizePost({ title: '  Мой   пост ', slides: [{ type: 'pairs', rows: [{ en: 'Hi' }, { en: 'Bye' }, { en: 'Third' }] }, { type: 'video' }, { type: 'formula', parts: [{ en: 'a' }] }, ...Array(6).fill({ type: 'photo' })] })
    expect(p.title).toBe('Мой пост')
    expect(p.slides).toHaveLength(MAX_SLIDES)
    expect(p.slides[0].rows.map(r => r.en)).toEqual(['Hi', 'Bye'])
    expect(p.slides[1].parts).toHaveLength(3)
    expect(p).toMatchObject({ showTranslation: 'always', gameEnabled: true, published: false, previewOnly: false })
  })
  it('строка базы и пост переводятся друг в друга; статус — три состояния', () => {
    const p = normalizePost({ id: 'x', title: 't', show_translation: 'tap', game_enabled: false, published: true, preview_only: true, sort: 4, slides: [emptySlide('pairs')] })
    expect(p).toMatchObject({ showTranslation: 'tap', gameEnabled: false, sort: 4 })
    expect(statusOf(p)).toBe('preview')
    expect(postRow(p)).toMatchObject({ id: 'x', show_translation: 'tap', game_enabled: false, published: true, preview_only: true, sort: 4 })
    expect(['draft', 'preview', 'published'].map(s => statusOf(statusFlags(s)))).toEqual(['draft', 'preview', 'published'])
  })
  it('картинка — только адрес (http, путь, blob); мусор отбрасывается', () => {
    const s = normalizeSlide({ type: 'pairs', rows: [{ en: 'a', img: 'javascript:alert(1)' }, { en: 'b', img: 'https://x/y.webp' }] })
    expect(s.rows.map(r => r.img)).toEqual(['', 'https://x/y.webp'])
  })
  it('JSON: экспорт без id и статуса, импорт — всегда черновик; ошибки различаются', () => {
    const json = JSON.stringify(postJson({ ...PAIRS, id: 'x', published: true }))
    expect(JSON.parse(json)).not.toHaveProperty('id')
    const back = parsePostJson(json).post
    expect(back).toMatchObject({ id: null, published: false, title: PAIRS.title })
    expect(back.slides).toEqual(PAIRS.slides)
    expect(parsePostJson('{oops').error).toBe('bad')
    expect(parsePostJson('[]').error).toBe('bad')
    expect(parsePostJson('{"format":"pithy-lesson","slides":[]}').error).toBe('format')
    expect(parsePostJson('{"title":"x","slides":[{"type":"nope"}]}').error).toBe('empty')
  })
  it('ключ озвучки: слово и фраза без знаков — ключ слова; со знаками внутри — say:…; без латиницы — нет', () => {
    expect(postKey('Bored')).toBe('bored')
    expect(postKey('Give me a minute!')).toBe('give me a minute')
    expect(postKey("Come on, let's go!")).toBe("say:come on let's go")
    expect(postKey('привет')).toBeNull()
    expect(postKey('')).toBeNull()
  })
  it('фразы поста: по порядку, пример блока — отдельная фраза и не играет', () => {
    const list = phrasesOf(PHOTO)
    expect(list.slice(0, 2)).toMatchObject([{ id: '0.0', en: 'bored', play: true, kind: 'phrase' }, { id: '0.0.ex', en: "I'm so bored today.", play: false, kind: 'example' }])
    expect(list).toHaveLength(12)
    expect(phrasesOf(FORMULA).filter(p => p.play).map(p => p.en)).toEqual(['brunch', 'smog', 'webinar'])
  })
})

describe('какая игра получится', () => {
  it('пример «фото»: шесть слов — настоящая игра, когда озвучены слова и переводы', () => {
    expect(raceItems(PHOTO).map(w => w.text)).toEqual(['bored', 'boring', 'tired', 'tiring', 'excited', 'exciting'])
    const g = gameOf(PHOTO, voicedLib(PHOTO))
    expect(g.kind).toBe('race')
    expect(g.words).toHaveLength(6)
    expect(g.why).toContain('6')
  })
  it('слов хватает, но переводы не озвучены — мини-игра и подсказка, что озвучить; библиотека не загружена — тоже мини-игра', () => {
    expect(gameOf(PHOTO, voicedLib(PHOTO, false))).toMatchObject({ kind: 'quiz', why: expect.stringContaining('не озвучено: 6') })
    expect(gameOf(PHOTO, null).kind).toBe('quiz')
  })
  it('пример «пары» (фразы из нескольких слов) и «формула» (три слова) — мини-игра с объяснением', () => {
    expect(gameOf(PAIRS, voicedLib(PAIRS))).toMatchObject({ kind: 'quiz', why: expect.stringContaining(`нужно ${RACE_MIN}`) })
    expect(gameOf(FORMULA, voicedLib(FORMULA)).kind).toBe('quiz')
    expect(gameOf(FORMULA, voicedLib(FORMULA)).items).toHaveLength(3)
  })
  it('игра выключена или играть не из чего — игры нет', () => {
    expect(gameOf({ ...PHOTO, gameEnabled: false }, voicedLib(PHOTO))).toMatchObject({ kind: 'none', why: POST_TEXTS.gameOff })
    const one = normalizePost({ gameEnabled: true, slides: [{ type: 'pairs', rows: [{ en: 'Hi', ru: 'Привет', play: true }, { en: 'Bye', ru: 'Пока', play: false }] }] })
    expect(gameOf(one, null).kind).toBe('none')
  })
  it('в настоящую игру не идут: служебные слова, длинные фразы, фразы со знаками, повтор перевода, перевод латиницей; не больше восьми слов', () => {
    const rows = [['the', 'этот'], ['a very long phrase here', 'длинно'], ["don't, please", 'не надо'], ['cat', 'кот'], ['kitty', 'кот'], ['dog', 'dog']]
    const p = normalizePost({ slides: rows.map(([en, ru]) => ({ type: 'pairs', rows: [{ en, ru, play: true }] })).slice(0, 5) })
    expect(raceItems(p).map(w => w.text)).toEqual(['cat'])
    const many = normalizePost({ slides: Array.from({ length: 5 }, (_, i) => ({ type: 'pairs', rows: [{ en: `word${'ab'[0]}${'abcdefghij'[i * 2]}`, ru: `слово${'абвгдежзик'[i * 2]}`, play: true }, { en: `word${'abcdefghij'[i * 2 + 1]}`, ru: `слово${'абвгдежзик'[i * 2 + 1]}`, play: true }] })) })
    expect(playItems(many)).toHaveLength(10)
    expect(raceItems(many)).toHaveLength(RACE_MAX)
  })
  it('план настоящей игры: короткий состав знакомства со своим флагом post, без записи в память; слова идут как есть в обоих проходах', () => {
    const words = raceItems(PHOTO), plan = postPlan(words, 'p1')
    expect(plan).toMatchObject({ game: 'race', round: 'intro', intro: true, post: true, starter: true, memoryWrite: false, seed: 'post-p1' })
    expect(sprintWords(plan).map(w => w.text)).toEqual(words.map(w => w.text))
    expect(catchWords(plan).map(w => w.translation)).toEqual(words.map(w => w.translation))
    expect(postPlan([])).toBeNull()
  })
})

describe('озвучка и публикация', () => {
  it('что озвучить: все английские фразы; переводы голосом Пита — только когда слов хватает на настоящую игру', () => {
    expect(voiceJobs(PHOTO, new Map()).filter(j => j.ru)).toHaveLength(6)
    expect(voiceJobs(PHOTO, new Map()).filter(j => !j.ru)).toHaveLength(12)
    expect(voiceJobs(PAIRS, new Map()).every(j => !j.ru)).toBe(true)
    expect(voiceJobs(PAIRS, voicedLib(PAIRS))).toEqual([])
  })
  it('адрес озвучки фразы — по ключу из библиотеки', () => {
    expect(audioOf('Bored!', new Map([['bored', { url: 'u' }]]))).toBe('u')
    expect(audioOf('bored', null)).toBeNull()
  })
  it('пример готов к публикации, когда всё озвучено; иначе — понятный список', () => {
    expect(publishBlockers(PAIRS, voicedLib(PAIRS))).toEqual([])
    expect(publishBlockers(PAIRS, new Map()).join(' ')).toContain('Не озвучено: «Give me a minute»')
    expect(publishBlockers(PAIRS, null)).toContain(POST_TEXTS.blockNoLib)
  })
  it('пустые поля, нет фото, нет названия, игра без слов — каждая причина названа с местом', () => {
    const p = normalizePost({ gameEnabled: true, slides: [{ type: 'pairs', rows: [{ en: 'Hi', ru: '', img: '' }] }, { type: 'photo', blocks: [{ en: '', img: '/a.png' }, { en: 'ok', ru: 'ок', img: '/a.png', ex: 'It is ok', exRu: '' }] }, { type: 'formula', parts: [{ en: 'a', ru: 'а' }, { en: 'привет', ru: 'б' }, { en: 'c', ru: 'в' }] }] })
    const b = publishBlockers(p, new Map()).join('\n')
    expect(b).toContain(POST_TEXTS.blockTitle)
    expect(b).toContain('Слайд 1, строка 1: нет перевода')
    expect(b).toContain('Слайд 1, строка 1: нет фото')
    expect(b).toContain('Слайд 2, блок 1: не заполнена английская фраза')
    expect(b).toContain('Слайд 2, блок 2: у примера нет перевода')
    expect(b).toContain('Слайд 3, часть 2: английская фраза должна быть латиницей')
    expect(b).not.toContain('Слайд 3, часть 1: нет фото') // у формулы фото необязательны
    expect(b).toContain(POST_TEXTS.blockGame)
    expect(publishBlockers(normalizePost({ title: 't' }), new Map())).toContain(POST_TEXTS.blockSlides)
  })
})

describe('место постов в ленте', () => {
  const vids = n => Array.from({ length: n }, (_, i) => ({ id: `v${i}` }))
  const posts = n => Array.from({ length: n }, (_, i) => ({ id: `p${i}` }))
  const ids = list => list.map(m => m.id)
  it('пост после каждых N роликов, по порядку постов; ролики остаются в своём порядке', () => {
    expect(ids(mixPosts(vids(7), posts(2), 3))).toEqual(['v0', 'v1', 'v2', 'post:p0', 'v3', 'v4', 'v5', 'post:p1', 'v6'])
    expect(ids(mixPosts(vids(7), posts(2), 3)).filter(i => !i.startsWith('post:'))).toEqual(ids(vids(7)))
  })
  it('роликов мало — шаг уменьшается, показываются все посты; постов больше роликов — по одному после ролика', () => {
    expect(ids(mixPosts(vids(4), posts(2), 3))).toEqual(['v0', 'v1', 'post:p0', 'v2', 'v3', 'post:p1'])
    expect(ids(mixPosts(vids(2), posts(3), 3))).toEqual(['v0', 'post:p0', 'v1', 'post:p1'])
  })
  it('нет роликов или нет постов — список как был (тот же массив)', () => {
    const v = vids(3)
    expect(mixPosts(v, [], 3)).toBe(v)
    expect(mixPosts([], posts(2), 3)).toEqual([])
  })
  it('настройка шага: число из настройки, мусор — по умолчанию 3, не больше 20', () => {
    expect([everyOf({ every: 5 }), everyOf(null), everyOf({ every: 0 }), everyOf({ every: 'x' }), everyOf({ every: 99 }), everyOf(2)]).toEqual([5, DEFAULT_EVERY, DEFAULT_EVERY, DEFAULT_EVERY, 20, 2])
  })
  it('черновики в ленту не идут; превью видит только админ; пост без слайдов не показывается', () => {
    const list = [{ id: 'd', published: false, slides: [1] }, { id: 'pv', published: true, previewOnly: true, slides: [1] }, { id: 'ok', published: true, slides: [1] }, { id: 'empty', published: true, slides: [] }]
    expect(visiblePosts(list).map(p => p.id)).toEqual(['ok'])
    expect(visiblePosts(list, true).map(p => p.id)).toEqual(['pv', 'ok'])
  })
  it('пост в ленте — псевдо-модуль с пустыми полями модуля', () => {
    expect(postModule({ id: 'a' })).toMatchObject({ id: 'post:a', isPost: true, title: '', wordTranslations: [], lessonIds: [] })
  })
})

describe('мини-игра «Выбери перевод»', () => {
  const items = playItems(FORMULA), pool = phrasesOf(FORMULA).map(p => p.ru)
  it('раунд на каждую играющую фразу; три разных варианта, верный ровно один; одно семя — одна игра', () => {
    const rounds = buildQuiz(items, pool, 's')
    expect(rounds.map(r => r.en).sort()).toEqual(['brunch', 'smog', 'webinar'])
    for (const r of rounds) {
      expect(r.options).toHaveLength(OPTIONS)
      expect(new Set(r.options.map(o => o.text)).size).toBe(OPTIONS)
      expect(r.options.filter(o => o.right).map(o => o.text)).toEqual([r.ru])
    }
    expect(buildQuiz(items, pool, 's')).toEqual(rounds)
  })
  it('в посте всего два перевода — вариантов два', () => {
    const two = [{ id: 'a', en: 'hi', ru: 'привет', key: 'hi' }, { id: 'b', en: 'bye', ru: 'пока', key: 'bye' }]
    expect(buildQuiz(two, [], 's').every(r => r.options.length === 2)).toBe(true)
  })
  it('ход игры: ответ → дальше → итог; второй ответ на раунд и «дальше» без ответа не считаются', () => {
    let s = startQuiz(buildQuiz(items, pool, 's'))
    expect(nextRound(s)).toBe(s)
    const right = r => r.options.findIndex(o => o.right)
    s = pickOption(s, right(s.rounds[0]))
    expect(pickOption(s, 0)).toBe(s)
    s = nextRound(s)
    s = pickOption(s, (right(s.rounds[1]) + 1) % OPTIONS)
    s = nextRound(pickOption(nextRound(s), right(s.rounds[2])))
    expect(s.done).toBe(true)
    expect(quizResult(s)).toEqual({ ok: 2, total: 3, tone: 'some' })
  })
  it('тон итога: всё верно, половина и больше, меньше половины', () => {
    const r = ok => quizResult({ rounds: Array(4).fill({}), ok }).tone
    expect([r(4), r(2), r(1)]).toEqual(['all', 'some', 'few'])
  })
})

describe('тексты', () => {
  it('подстановки заполняются, неизвестные остаются на месте', () => {
    expect(fill('Слайд {n} из {total}', { n: 1, total: 3 })).toBe('Слайд 1 из 3')
    expect(fill('{x}', {})).toBe('{x}')
  })
  it('все тексты — непустые строки', () => {
    for (const [k, v] of Object.entries(POST_TEXTS)) expect(typeof v === 'string' && v.length > 0, k).toBe(true)
  })
})
