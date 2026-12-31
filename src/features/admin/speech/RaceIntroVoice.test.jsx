import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'

// Страж расположения (просьба владельца 2026-12-31): «Знакомство» — отдельный блок на самом верху вкладки «Голос», а не кнопка внутри «Озвучки Пита».
const read = name => readFileSync(new URL(name, import.meta.url), 'utf8')

describe('«Знакомство» наверху вкладки «Голос»', () => {
  it('место блока — первым в секции «Встряхнём память», выше заголовка и кнопки стенда', () => {
    const block = read('./RaceBlock.jsx')
    const section = block.slice(block.indexOf('data-testid="race-block"'))
    expect(section.indexOf('rv-intro-slot')).toBeGreaterThan(-1)
    expect(section.indexOf('rv-intro-slot')).toBeLessThan(section.indexOf('<h3'))
    expect(block).toMatch(/<RaceVoiceTable introSlot=\{introSlot\}/)
  })
  it('таблица «Озвучка Пита» отдаёт реплики знакомства блоку и сама их не рисует', () => {
    const table = read('./RaceVoiceTable.jsx')
    expect(table).toMatch(/<RaceIntroVoice rows=\{intro\}[^>]*slot=\{introSlot\}/)
    expect(table).not.toMatch(/rv-intro-toggle/)
    const intro = read('./RaceIntroVoice.jsx')
    expect(intro).toMatch(/createPortal\(/)
    expect(intro).toMatch(/rv-intro-voice-missing/)
  })
})
