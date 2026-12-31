import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { introVoiceBlocks } from './introVoiceBlocks.js'
import { INTRO_LINES } from '../../pitrace/intro/introLines.js'

// Стражи расположения (просьбы владельца 2026-12-31): «Знакомство» — наверху вкладки «Голос»; приглашение в ленте — отдельным блоком, не вперемешку с игрой.
const read = name => readFileSync(new URL(name, import.meta.url), 'utf8')

describe('«Знакомство» наверху вкладки «Голос»', () => {
  it('место блоков — первым в секции «Встряхнём память», выше заголовка и кнопки стенда', () => {
    const block = read('./RaceBlock.jsx')
    const section = block.slice(block.indexOf('data-testid="race-block"'))
    expect(section.indexOf('rv-intro-slot')).toBeGreaterThan(-1)
    expect(section.indexOf('rv-intro-slot')).toBeLessThan(section.indexOf('<h3'))
    expect(block).toMatch(/<RaceVoiceTable introSlot=\{introSlot\}/)
  })
  it('таблица «Озвучка Пита» отдаёт реплики знакомства блокам и сама их не рисует', () => {
    const table = read('./RaceVoiceTable.jsx')
    expect(table).toMatch(/<RaceIntroVoice rows=\{intro\}[^>]*slot=\{introSlot\}/)
    expect(table).not.toMatch(/rv-intro-toggle/)
    expect(read('./RaceIntroVoice.jsx')).toMatch(/createPortal\(/)
  })
  it('два блока: приглашение в ленте (7 реплик по порядку речи) и игра (3); каждая реплика каталога ровно в одном', () => {
    const [feed, game] = introVoiceBlocks(INTRO_LINES.map(l => ({ id: l.id })))
    expect(feed.title).toBe('Приглашение Пита в ленте')
    expect(feed.rows.map(r => r.id)).toEqual(['intro_invite_hi', 'intro_invite_name', 'intro_invite', 'intro_invite_again', 'intro_later_ok', 'intro_later_back', 'intro_later_why'])
    expect(feed.parts.map(p => p.rows.length)).toEqual([3, 1, 3])
    expect(game.rows.map(r => r.id)).toEqual(['intro_start', 'intro_start_tap', 'intro_done'])
    expect([...feed.rows, ...game.rows].map(r => r.id).sort()).toEqual(INTRO_LINES.map(l => l.id).sort())
  })
  it('реплика, которой нет в раскладке, не теряется — уходит в «Прочее» блока игры', () => {
    const blocks = introVoiceBlocks([{ id: 'intro_start' }, { id: 'intro_new_line' }])
    expect(blocks).toHaveLength(1)
    expect(blocks[0].parts.at(-1)).toEqual({ title: 'Прочее', rows: [{ id: 'intro_new_line' }] })
  })
})
