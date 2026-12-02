import { describe, it, expect } from 'vitest'
import { buildReview, answersOf, lineRow } from './reviewModel.js'
import { parseDialogJson } from '../dialogImport.js'
import { collectVoiceLines } from '../dialogVoice.js'
import { MIKAFE } from '../engine/mikafeSample.js'

const fullVoice = () => Object.fromEntries(collectVoiceLines(MIKAFE).map(l => [l.key, { url: 'https://x.r2.dev/a.mp3' }]))

describe('buildReview: «Микафе»', () => {
  it('у всех реплик Мии есть перевод — нет ни одной «без перевода»', () => {
    const r = buildReview(MIKAFE, {})
    expect(r.gaps.noRu).toEqual([])
    expect(r.summary.noRu).toBe(0)
  })
  it('без озвучки: список «не озвучено» полный (Мия и Пит), уникальных реплик столько же, сколько в карте озвучки', () => {
    const r = buildReview(MIKAFE, {})
    expect(r.summary.voiced).toBe(0)
    expect(r.summary.noVoice).toBe(r.summary.lines)
    expect(r.gaps.noVoice.some(g => g.who === 'pit')).toBe(true)
    expect(r.gaps.noVoice.some(g => g.who === 'mia' && /ход «order», вопрос/.test(g.where))).toBe(true)
    expect(r.summary.ready).toBe(false)
  })
  it('всё озвучено и переведено: диалог готов', () => {
    const r = buildReview(MIKAFE, fullVoice())
    expect(r.summary).toMatchObject({ noVoice: 0, noRu: 0, noVisual: 0, errors: 0, ready: true, voiced: r.summary.lines })
  })
  it('частичная озвучка: считает остаток и называет место', () => {
    const v = fullVoice()
    delete v['small or large?']
    const r = buildReview(MIKAFE, v)
    expect(r.summary.noVoice).toBe(1)
    expect(r.gaps.noVoice[0]).toMatchObject({ text: 'Small or large?', who: 'mia' })
    expect(r.gaps.noVoice[0].where).toBe('ход «size», вопрос')
  })
  it('детектит нехватку: реплика без перевода, ход без картинки', () => {
    const d = JSON.parse(JSON.stringify(MIKAFE))
    d.turns[0].ask = ['Hello!']
    delete d.turns[1].visual
    const r = buildReview(d, fullVoice())
    expect(r.gaps.noRu.some(g => g.text === 'Hello!' && g.where === 'ход «order», вопрос')).toBe(true)
    expect(r.gaps.noVisual).toEqual(['size'])
    expect(r.summary.ready).toBe(false)
  })
  it('интенты: развёрнутые ответы, флаги цели и переноса, открытые шаблоны', () => {
    const r = buildReview(MIKAFE, {})
    const taste = r.turns.find(t => t.id === 'taste')
    expect(taste.intents.find(i => i.id === 'target').flags).toContain('цель')
    expect(r.turns.find(t => t.id === 'dessert').intents.find(i => i.id === 'reason').flags).toContain('перенос')
    const a = answersOf({ say: '(a)? pizza (please)?' })
    expect(a.total).toBe(4)
    expect(answersOf({ say: 'i like **' }).open).toBe(true)
  })
  it('подсказки по ступеням с пометкой «авто» и озвучкой', () => {
    const r = buildReview(MIKAFE, {})
    const taste = r.turns.find(t => t.id === 'taste')
    expect(taste.hints.map(h => h.text)).toEqual(["I'm trying", "I'm trying to please ___", "I'm trying to please both"])
    expect(taste.hints.every(h => !h.manual)).toBe(true)
  })
  it('стандартные реплики Мии с переводом; подколки Пита по-русски (перевод не нужен)', () => {
    const r = buildReview(MIKAFE, {})
    expect(r.defaults.every(l => l.ru)).toBe(true)
    expect(r.pit.flatMap(g => g.rows).every(l => /[а-яё]/i.test(l.text))).toBe(true)
  })
  it('lineRow: ключ озвучки по тексту', () => {
    expect(lineRow({ text: 'Hi!', ru: 'Привет!' }, 'mia', { 'hi!': { url: 'u' } })).toMatchObject({ voiced: true, ru: 'Привет!' })
  })
})

describe('parseDialogJson', () => {
  it('сам диалог, обёртка pitDialog и файл модуля', () => {
    expect(parseDialogJson(JSON.stringify(MIKAFE)).dialog.id).toBe('mikafe-pizza')
    expect(parseDialogJson(JSON.stringify({ pitDialog: MIKAFE })).dialog.id).toBe('mikafe-pizza')
    expect(parseDialogJson(JSON.stringify({ final: { pitDialog: MIKAFE } })).dialog.id).toBe('mikafe-pizza')
    expect(parseDialogJson(JSON.stringify(MIKAFE)).problems).toEqual([])
  })
  it('ошибки: пусто, битый JSON, не диалог', () => {
    expect(parseDialogJson('')).toEqual({ dialog: null, error: null, problems: [] })
    expect(parseDialogJson('{').error).toMatch(/JSON не читается/)
    expect(parseDialogJson('{"format":"pithy-lesson"}').error).toMatch(/не диалог/)
  })
})
