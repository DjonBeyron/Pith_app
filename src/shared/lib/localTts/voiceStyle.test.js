import { describe, it, expect } from 'vitest'
import { cleanStyle, styleBody, sameStyle, styleText, STYLE_DEFAULT, STYLE_PRESETS } from './voiceStyle.js'

describe('настройки звучания голоса (озвучка на ПК)', () => {
  it('пустой и битый ввод — настройки модели; значения зажаты в пределы', () => {
    expect(cleanStyle(null)).toEqual(STYLE_DEFAULT)
    expect(cleanStyle({ temperature: 9, top_p: 'x', bright: -3, loud: false })).toEqual({ temperature: 1.5, top_p: 1, bright: 0, loud: false })
  })
  it('серверу уходят яркость и громкость всегда, параметры модели — только изменённые', () => {
    expect(styleBody(STYLE_DEFAULT)).toEqual({ bright: 0, loud: true })
    expect(styleBody({ temperature: 1.1, top_p: 0.8, bright: 3 })).toEqual({ temperature: 1.1, top_p: 0.8, bright: 3, loud: true })
  })
  it('наборы разные и в пределах; текст для человека', () => {
    for (const p of STYLE_PRESETS) expect(cleanStyle(p.style)).toEqual(p.style)
    expect(new Set(STYLE_PRESETS.map(p => JSON.stringify(p.style))).size).toBe(STYLE_PRESETS.length)
    expect(sameStyle({}, STYLE_DEFAULT)).toBe(true)
    expect(styleText({ temperature: 1.1, bright: 3 })).toBe('живость 1.1 · разброс 1 · яркость +3 дБ · громкость выровнена')
  })
})
