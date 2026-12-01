import { describe, it, expect } from 'vitest'
import { iconFor, isPrice, labelOf } from './dialogIcons.js'
import { MIKAFE } from '../engine/mikafeSample.js'

describe('картинки вариантов', () => {
  it('у каждого варианта сценария «Микафе» есть картинка или это цена', () => {
    const missing = []
    for (const t of MIKAFE.turns) for (const id of t.visual?.items ?? []) if (!iconFor(id) && !isPrice(id)) missing.push(`${t.id}:${id}`)
    expect(missing).toEqual([])
  })
  it('регистр не важен, неизвестного нет, подпись с заглавной', () => {
    expect(iconFor('Cheese')).toBe(iconFor('cheese'))
    expect(iconFor('unicorn')).toBeNull()
    expect(labelOf('ice cream')).toBe('Ice cream')
    expect(isPrice('38')).toBe(true)
    expect(isPrice('small')).toBe(false)
  })
})
