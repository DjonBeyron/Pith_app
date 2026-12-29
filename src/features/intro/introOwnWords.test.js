import { describe, it, expect, vi } from 'vitest'
import { introLadder, normalizeLadderSetting, ladderSetting, resolveLadder, ladderCandidates } from '../pitrace/intro/introLadder.js'
import { ownTranslation, ownCandidate } from '../pitrace/intro/introLadderOwn.js'
import { buildIntroGame } from '../pitrace/intro/introPlan.js'
import { introOutcome } from '../pitrace/intro/introOutcome.js'
import { sprintWords, catchWords } from '../pitrace/raceWords.js'
import { INTRO_TEXTS, mistakesToSeed, seedableMistakes, onlyOwnMistakes } from '../../shared/lib/intro/introTexts.js'
import { storyOf } from './introFlow.js'
import { seedMistakes } from './introSeed.js'

// Свои слова в лесенке первой игры (решение владельца 2026-12-29): набор не зависит от модулей — игра собирается вообще без них,
// своё слово играет наравне со словом модуля, а в память кладутся только ошибки в словах модулей (у своих нет урока).
const OWN = [['cat', 'кот', 'A1'], ['dog', 'собака', 'A1'], ['house', 'дом', 'A1'], ['window', 'окно', 'A2'], ['weather', 'погода', 'A2'], ['journey', 'поездка', 'B1'], ['purpose', 'цель', 'B2']]
const setting = { v: 2, words: OWN.map(([word, translation, level]) => ({ word, translation, level })) }
const lib = new Map(OWN.flatMap(([w, t]) => [[w, { url: 'u' }], [`ru:${t}`, { url: 'u' }]]))
const noModules = { curricula: [], lessons: [], wordAudio: lib, errors: [] }

describe('настройка лесенки со своими словами', () => {
  it('своё слово — запись с переводом; перевод чистится, пустой — не своё', () => {
    expect(normalizeLadderSetting({ v: 2, words: [{ word: ' Cat ', level: 'a1', translation: '  кот. ' }] })).toEqual([{ word: 'cat', level: 'A1', moduleId: null, translation: 'кот' }])
    expect(ownTranslation('  ')).toBeNull(); expect(ownTranslation(5)).toBeNull(); expect(ownTranslation('дом')).toBe('дом')
  })
  it('старая настройка (v: 1, без переводов) читается как раньше — слова модулей', () => {
    const old = { v: 1, words: [{ word: 'meet', level: 'A2', moduleId: 'm1' }, 'nice'] }
    expect(normalizeLadderSetting(old)).toEqual([{ word: 'meet', level: 'A2', moduleId: 'm1' }, { word: 'nice', level: 'A1', moduleId: null }])
  })
  it('сохранили → прочитали: свои слова на месте, формат v: 2', () => {
    const saved = JSON.parse(JSON.stringify(ladderSetting(setting.words)))
    expect(saved.v).toBe(2); expect(normalizeLadderSetting(saved)).toEqual(normalizeLadderSetting(setting))
  })
})

describe('игра собирается из своих слов, вообще без модулей', () => {
  it('семь озвученных своих слов — лесенка из настройки, план игры из них, в обоих проходах, по порядку', () => {
    const g = buildIntroGame(noModules, setting)
    expect(g).toMatchObject({ ok: true, source: 'setting', dropped: [] })
    expect(g.ladder.map(w => [w.text, w.translation, w.level, w.own, w.moduleId, w.lessonId])).toEqual(OWN.map(([w, t, l]) => [w, t, l, true, null, null]))
    expect(g.plan.intro).toBe(true)
    expect(sprintWords(g.plan).map(w => w.text)).toEqual(OWN.map(x => x[0])); expect(catchWords(g.plan).map(w => w.text)).toEqual(OWN.map(x => x[0]))
    expect(sprintWords(g.plan).map(w => w.translation)).toEqual(OWN.map(x => x[1]))
  })
  it('годных своих слов меньше шести (не озвучен перевод, служебное слово) — игра не собирается, причины названы', () => {
    const few = new Map(lib); few.delete('ru:кот'); few.delete('dog')
    const g = introLadder({ ...noModules, wordAudio: few }, setting)
    expect(g).toMatchObject({ ok: false, why: 'few' }); expect(g.dropped.map(d => d.word)).toEqual(['cat', 'dog'])
    expect(resolveLadder({ words: [{ word: 'the', translation: 'этот', level: 'A1' }] }, [], lib).dropped[0].why).toBe('служебное слово')
  })
  it('одинаковый перевод у двух своих слов — второе пропускается', () => {
    const r = resolveLadder({ words: [{ word: 'cat', translation: 'кот', level: 'A1' }, { word: 'dog', translation: 'кот', level: 'A1' }] }, [], new Map([...lib, ['ru:кот', { url: 'u' }]]))
    expect(r.ladder.map(w => w.text)).toEqual(['cat']); expect(r.dropped[0].why).toMatch(/перевод уже есть/)
  })
  it('своё слово и слова модулей вперемешку; модули появились — игра не ломается', () => {
    const curricula = ['meet', 'nice'].map((w, i) => ({ id: `m${i}`, title: w, published: true, lesson_ids: ['s', `l-${w}`, 'f'], word_translations: [{ w, t: `пер-${w}` }] }))
    const lessons = ['meet', 'nice'].map(w => ({ id: `l-${w}`, title: w }))
    const mixLib = new Map([...lib, ...['meet', 'nice'].flatMap(w => [[w, { url: 'u' }], [`ru:пер-${w}`, { url: 'u' }]])])
    const g = introLadder({ curricula, lessons, wordAudio: mixLib, errors: [] }, { v: 2, words: [{ word: 'meet', level: 'A1' }, ...setting.words.slice(0, 5)] })
    expect(g.source).toBe('setting'); expect(g.ladder.map(w => [w.text, !!w.own, !!w.lessonId])).toEqual([['meet', false, true], ...OWN.slice(0, 5).map(x => [x[0], true, false])])
  })
  it('такое же слово с тем же переводом появилось в модуле с уроком — своё слово начинает ссылаться на него (ошибка пойдёт в память)', () => {
    const deps = { curricula: [{ id: 'm9', title: 'cat', published: true, lesson_ids: ['s', 'l-cat', 'f'], word_translations: [{ w: 'cat', t: 'кот' }] }], lessons: [{ id: 'l-cat', title: 'cat' }], wordAudio: lib }
    expect(ownCandidate({ word: 'cat', translation: 'кот' }, ladderCandidates(deps), lib)).toMatchObject({ own: true, moduleId: 'm9', lessonId: 'l-cat', voiced: true })
    expect(ownCandidate({ word: 'cat', translation: 'кошка' }, ladderCandidates(deps), lib)).toMatchObject({ moduleId: null, lessonId: null, voiced: false }) // другой перевод — другое слово игры
  })
})

describe('после игры: в память — только слова модулей, Пит не врёт', () => {
  const ladder = buildIntroGame(noModules, setting).ladder
  const res = missed => ({ weak: ladder.map(w => ({ text: w.text, acc: { pct: missed.includes(w.text) ? 40 : 95, a: { first: [missed.includes(w.text) ? { miss: true, ms: 900 } : { hit: true, ms: 900 }] }, b: { first: [{ hit: true, ms: 900 }] } } })) })
  it('итог игры на своих словах: ошибки есть, у них нет ни модуля, ни урока; сигнал уровня — полный', () => {
    const o = introOutcome(res(['dog', 'purpose']), ladder, { tap: true })
    expect(o.mistakes.map(m => [m.word, m.moduleId, m.lessonId])).toEqual([['dog', null, null], ['purpose', null, null]])
    expect(o.signal.obs).toHaveLength(14); expect(o.words).toHaveLength(7)
  })
  it('ошибки только в своих словах: в память не пишется ничего (и гостю тоже), Пит говорит нейтральную фразу', async () => {
    const o = introOutcome(res(['dog', 'purpose']), ladder, { tap: true })
    const seed = vi.fn(async () => ({ ok: true }))
    expect(await seedMistakes(o, { seed })).toEqual({ words: [], total: 2, failed: 0 }); expect(seed).not.toHaveBeenCalled()
    expect(onlyOwnMistakes(o.mistakes)).toBe(true)
    const s = storyOf({ seeded: [], total: 2, ownOnly: true })
    expect(s.lines.at(-1)).toBe(INTRO_TEXTS.mistakesOwn); expect(s.lines.join(' ')).not.toMatch(/положил|Ошибок в игре не было/)
  })
  it('ошибки и в своих, и в словах модулей: кладутся только слова модулей, Пит называет только их', async () => {
    const mistakes = [{ word: 'dog', moduleId: null, lessonId: null }, { word: 'meet', moduleId: 'm0', lessonId: 'l-meet' }, { word: 'cat', moduleId: null, lessonId: null }]
    expect(seedableMistakes(mistakes).map(m => m.word)).toEqual(['meet']); expect(mistakesToSeed(mistakes).map(m => m.word)).toEqual(['meet']); expect(onlyOwnMistakes(mistakes)).toBe(false)
    const seed = vi.fn(async () => ({ ok: true }))
    const r = await seedMistakes({ mistakes }, { seed })
    expect(seed).toHaveBeenCalledTimes(1); expect(seed).toHaveBeenCalledWith('meet', 'm0'); expect(r).toEqual({ words: ['meet'], total: 3, failed: 0 })
    expect(storyOf({ seeded: r.words, total: r.total }).lines.at(-1)).toBe(INTRO_TEXTS.mistakesFew.replace('{words}', 'meet'))
  })
  it('ошибок нет — прежняя похвала; ошибки в словах модулей, но запись не удалась — Пит о словах молчит (как раньше)', () => {
    expect(onlyOwnMistakes([])).toBe(false)
    expect(storyOf({ seeded: [], total: 0 }).lines.at(-1)).toBe(INTRO_TEXTS.mistakesNone)
    expect(storyOf({ seeded: [], total: 2, ownOnly: false }).lines).toEqual(INTRO_TEXTS.story)
  })
})
