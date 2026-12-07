import { describe, it, expect, vi, afterEach } from 'vitest'
import { drillOf, drillPlan, drillItems, drillVoiceRows, readDrill, saveDrill, knownInDrill } from './dialogDrill.js'
import { MIKAFE_PARTS } from '../engine/mikafeParts.js'
import { normalizePlan } from '../../rehearsal/rehearsalPlan.js'
import { buildRaceActs } from '../../pitrace/raceRecipe.js'
import { phraseStages } from '../../pitrace/raceStagesPhrases.js'
import { sprintWords } from '../../pitrace/raceWords.js'
import { phrasesOf } from '../../pitrace/racePhraseData.js'
import { memoryOn } from '../../pitrace/raceMemory.js'
import { nudgeOptions } from '../engine/dialogNudge.js'

afterEach(() => vi.unstubAllGlobals())
const store = () => { const mem = {}; vi.stubGlobal('localStorage', { getItem: k => mem[k] ?? null, setItem: (k, v) => { mem[k] = String(v) } }) }

describe('«Репетиция заказа» финала', () => {
  it('у диалога без drill репетиции нет', () => { expect(drillOf({ id: 'x' })).toBe(null); expect(drillPlan({ id: 'x' })).toBe(null) })
  it('«Микафе»: план актуальной игры «Встряхнём память» — конвейер слов (A и B) и «Скажи», без чужих слов, экзамена и записи в память', () => {
    const plan = normalizePlan(drillPlan(MIKAFE_PARTS))
    expect(plan).toMatchObject({ game: 'race', round: 'drill', noMia: true, starter: true, memoryWrite: false, source: 'node' })
    expect(plan.drill).toBeUndefined() // старого конвейера «Повтори за диктором» в плане нет
    expect(sprintWords(plan).map(w => w.text).sort()).toEqual(['both', 'cheese', 'large', 'pepperoni', 'small'])
    expect(sprintWords(plan).every(w => w.translation)).toBe(true)
    expect(phrasesOf(plan).map(p => p.text)).toEqual(['Large, please', 'Both, please', 'No, thanks', "I'm trying to save money", "I'm trying to eat healthy"]) // повтор пункта (blind) — одна фраза
    expect(memoryOn(plan)).toBe(false)
    expect(buildRaceActs(plan, false, true).acts.map(a => a.id)).toEqual(['sprint', 'phrases', 'summary'])
  })
  it('озвучка для игры: английские слова (и слова фраз), переводы и смыслы (ru:…), фразы целиком (phrase:…)', () => {
    const rows = drillVoiceRows(normalizePlan(drillPlan(MIKAFE_PARTS)))
    const keys = new Set(rows.map(r => r.key))
    for (const k of ['large', 'money', 'thanks', 'ru:как сказать большая', 'ru:а что значит маленькая', 'ru:тебе нужна большая', 'phrase:large please']) expect(keys.has(k), k).toBe(true)
    expect(rows.filter(r => r.kind === 'whole')).toHaveLength(5)
    expect(keys.size).toBe(rows.length)
    expect(rows.some(r => /репетиция/i.test(r.text))).toBe(false)
  })
  it('этапы: слова с вводной Пита, фразы без демо, потом ходы-вопросы (вопрос над лентой, Пит его не читает)', () => {
    const plan = normalizePlan(drillPlan(MIKAFE_PARTS))
    expect(plan.words.find(w => w.text === 'large').say).toBe('как сказать большая')
    const act = buildRaceActs(plan, false, true).acts.find(a => a.id === 'phrases')
    expect(act).toMatchObject({ noDemo: true, asks: true })
    const kit = { tap: false, stages: [], push: s => kit.stages.push(s), announce: (a, o) => kit.stages.push({ type: 'announce', ...o }) }
    phraseStages(kit, act)
    const turns = kit.stages.at(-1).turns
    expect(kit.stages[0].line).toBe('race_phrases_say'); expect(kit.stages.at(-1).step.phrases.demo).toBeUndefined()
    expect(turns.filter(t => t.pass === 3).map(t => t.ask.text)).toEqual(['Small or large?', 'Cheese or pepperoni?', 'And a chocolate cake?', 'My cake is very good. No?'])
    expect(turns.map(t => t.idx)).toEqual(turns.map((_, i) => i)); expect(turns.findIndex(t => t.pass === 3)).toBe(10)
  })
  it('итог игры → пункты репетиции: чисто — сам, с промахом — с помощью, не прозвучало — нет', () => {
    const res = { phrases: [{ text: 'Large, please', weak: false }, { text: 'Both, please', weak: true }] }
    const outcomes = () => ({ large: { outcome: 'good' }, small: { outcome: 'hard' }, cheese: { outcome: 'again' } })
    const by = Object.fromEntries(drillItems(MIKAFE_PARTS, res, outcomes).map(x => [x.key, x.result]))
    expect(by).toMatchObject({ large: 'self', small: 'helped', cheese: 'none', pepperoni: 'none', 'large please': 'self', 'both please': 'helped', 'no thanks': 'none' })
  })
  it('каждый готовый ответ репетиции есть среди подсказок кафе (иначе связь с подсказками не сработает)', () => {
    const shown = new Set(MIKAFE_PARTS.turns.flatMap(t => nudgeOptions(t, true)?.items ?? []).map(o => o.text))
    for (const en of ['Large, please', 'Both, please', 'No, thanks']) expect(shown.has(en), en).toBe(true)
  })
  it('пройдена — запоминается; сказанное само в сцене узнаётся по тексту подсказки', () => {
    store()
    expect(readDrill('mikafe-pizza').done).toBe(false)
    saveDrill('mikafe-pizza', [{ key: 'large please', result: 'self' }, { key: 'both please', result: 'helped' }])
    const st = readDrill('mikafe-pizza')
    expect(st.done).toBe(true)
    expect(knownInDrill(st, 'Large, please')).toBe(true)
    expect(knownInDrill(st, 'Both, please')).toBe(false)
    expect(knownInDrill(st, 'Hi')).toBe(false)
  })
})
