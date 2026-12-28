import { describe, it, expect } from 'vitest'
import { ICON_NAMES, isKnownIcon } from './dialogIconNames.js'
import { iconFor } from '../ui/dialogIcons.js'

describe('имена картинок для линтера', () => {
  it('у каждого имени есть фигура, незнакомое имя фигуры не имеет', () => {
    for (const id of ICON_NAMES) expect(iconFor(id), id).not.toBeNull()
    expect(isKnownIcon('Half and Half')).toBe(true)
    expect(isKnownIcon('umbrella')).toBe(false)
    expect(iconFor('umbrella')).toBeNull()
  })
  it('список полный: все картинки образцов в нём есть', async () => {
    const { MIKAFE_PARTS } = await import('./mikafeParts.js'), { MIKAFE } = await import('./mikafeSample.js'), { MIKAFE_EASY } = await import('./mikafeEasy.js')
    for (const d of [MIKAFE_PARTS, MIKAFE, MIKAFE_EASY]) for (const t of [...d.turns, ...(d.revisit?.turns ?? [])]) {
      for (const id of [...(t.visual?.items ?? []), ...t.intents.map(i => i.icon).filter(Boolean)]) if (!/^\d+$/.test(id)) expect(isKnownIcon(id), id).toBe(true)
    }
  })
})
