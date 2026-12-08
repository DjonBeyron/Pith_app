import { describe, it, expect } from 'vitest'
import { DRILL_LINES, drillLinesOf } from './raceDrillLines.js'
import { RACE_LINES } from '../raceLines.js'
import { normalizeLines } from '../../player/modules/rotate-phone/wordLaneCatLines.js'

describe('реплики «Репетиции заказа»', () => {
  it('свои ключи drill_*, в каталоге игры их нет; общие — настоящие реплики игры; про Мию и «Встряхнём память» ни слова', () => {
    const race = new Set(RACE_LINES.map(l => l.id))
    for (const d of DRILL_LINES) { expect(d.id.startsWith('drill_')).toBe(true); expect(race.has(d.id)).toBe(false); expect(d.text).not.toMatch(/Ми[яию]|Встряхн/); for (const id of d.instead) expect(race.has(id), id).toBe(true) }
    expect(DRILL_LINES.filter(d => d.copy).map(d => d.instead[0])).toEqual(expect.arrayContaining(['race_good_1', 'race_soft_1', 'race_phrase_again', 'race_phrase_yes', 'race_slip_word']))
    expect(DRILL_LINES.find(d => d.id === 'drill_slip_word').open).toBe(true)
  })
  it('обычная игра получает свои реплики нетронутыми (тот же объект), разминка — свои на местах стартовой, объявления фраз и итога', () => {
    const lines = normalizeLines({ drill_start: { text: 'Разминка перед кафе, я говорю слово, а ты называешь его по-английски', url: 'u1', duration: 2 }, race_start: { text: RACE_LINES[0].text, url: 'u0', duration: 3 } })
    expect(drillLinesOf(lines, { round: 'stages' })).toBe(lines); expect(drillLinesOf(lines, null)).toBe(lines)
    const d = drillLinesOf(lines, { round: 'drill' })
    expect(d.race_start.url).toBe('u1'); expect(d.race_phrases_say.text).toMatch(/описываю ситуацию/); expect(d.race_done.text).toBe('Разминка позади, идём в кафе')
    expect(lines.race_start.url).toBe('u0'); expect(d.race_phrase_yes).toBe(lines.race_phrase_yes) // копия не озвучена — пока запись игры
    const own = normalizeLines({ drill_phrase_yes: { text: 'да, это оно', url: 'u2', duration: 1 }, race_phrase_yes: { text: 'да, это оно', url: 'u3', duration: 1 } })
    expect(drillLinesOf(own, { round: 'drill' }).race_phrase_yes.url).toBe('u2'); expect(own.race_phrase_yes.url).toBe('u3')
  })
})
