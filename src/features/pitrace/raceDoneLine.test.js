import { describe, it, expect } from 'vitest'
import { raceDoneLine } from './raceDoneLine.js'
import { RACE_LINES } from './raceLines.js'

const ids = new Set(RACE_LINES.map(l => l.id))
const voiced = Object.fromEntries([...ids].map(id => [id, { url: 'u' }]))
const plan = (over = {}) => ({ starter: true, seed: 's1', examLeft: 3, ...over })

describe('финальная реплика Пита', () => {
  it('стенд и уроки — прежние реплики', () => {
    expect(raceDoneLine({ plan: { seed: 's' }, old: 'race_done_gold' })).toBe('race_done_gold')
    expect(raceDoneLine({ plan: { seed: 's' } })).toBe('race_done')
  })
  it('игра из «Моей памяти»: после экзамена, до экзамена далеко, до экзамена близко', () => {
    expect(raceDoneLine({ plan: plan({ examLeft: 0 }), exam: true, lines: voiced })).toMatch(/^race_done_exam_[12]$/)
    expect(raceDoneLine({ plan: plan({ examLeft: 3 }), lines: voiced })).toMatch(/^race_done_far_[12]$/)
    expect(raceDoneLine({ plan: plan({ examLeft: 1 }), lines: voiced })).toMatch(/^race_done_near_[12]$/)
    expect(raceDoneLine({ plan: plan({ examLeft: 2 }), lines: voiced })).toMatch(/^race_done_near_[12]$/)
  })
  it('слова для экзамена есть, но его не было (режим «Пальцами») — про экзамен не говорим', () => {
    expect(raceDoneLine({ plan: plan({ examLeft: 0 }), lines: voiced })).toBe('race_done')
  })
  it('новая реплика не озвучена — звучит прежняя, итог не немой', () => {
    expect(raceDoneLine({ plan: plan(), old: 'race_done_gold', lines: { race_done_gold: { url: 'u' } } })).toBe('race_done_gold')
  })
  it('все варианты есть в каталоге озвучки; одно семя — одна реплика, разные семена дают оба варианта', () => {
    for (const k of ['far', 'near', 'exam']) for (const n of [1, 2]) expect(ids.has(`race_done_${k}_${n}`)).toBe(true)
    expect(raceDoneLine({ plan: plan(), lines: voiced })).toBe(raceDoneLine({ plan: plan(), lines: voiced }))
    expect(new Set(Array.from({ length: 30 }, (_, i) => raceDoneLine({ plan: plan({ seed: `k${i}` }), lines: voiced }))).size).toBe(2)
  })
})
