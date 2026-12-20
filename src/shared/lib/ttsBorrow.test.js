import { describe, it, expect } from 'vitest'
import { ttsPayer } from './ttsBorrow.js'

describe('ttsPayer — кто платит за реплику', () => {
  it('без заимствования каждый платит сам', () => { expect(ttsPayer('mia', '')).toBe('mia'); expect(ttsPayer(null, '')).toBe('pit') })
  it('Мия занимает у Пита: её реплики платит Пит, его — он сам', () => { expect(ttsPayer('mia', 'mia')).toBe('pit'); expect(ttsPayer(null, 'mia')).toBe('pit') })
  it('Пит занимает у Мии: его реплики платит Мия, её — она сама', () => { expect(ttsPayer(null, 'pit')).toBe('mia'); expect(ttsPayer('mia', 'pit')).toBe('mia') })
})
