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
  it('три блока по ходу знакомства: лента (7 реплик), игра (5), после игры (18); заголовки «Знакомство → …»; каждая реплика каталога ровно в одном', () => {
    const [feed, game, after] = introVoiceBlocks(INTRO_LINES.map(l => ({ id: l.id })))
    expect([feed.title, game.title, after.title]).toEqual(['Знакомство → приглашение в ленте', 'Знакомство → первая игра', 'Знакомство → после игры'])
    expect(feed.rows.map(r => r.id)).toEqual(['intro_invite_hi', 'intro_invite_name', 'intro_invite', 'intro_invite_again', 'intro_later_ok', 'intro_later_back', 'intro_later_why'])
    expect(feed.parts.map(p => p.rows.length)).toEqual([3, 1, 3])
    expect(game.rows.map(r => r.id)).toEqual(['intro_start', 'intro_start_tap', 'intro_pass', 'intro_pass_tap', 'intro_done'])
    expect(after.id).toBe('intro-after')
    expect(after.rows.map(r => r.id).slice(0, 8)).toEqual(['intro_story_go', 'intro_story_1a', 'intro_story_1b', 'intro_story_2a', 'intro_story_2b', 'intro_story_3', 'intro_story_4a', 'intro_story_4b']) // рассказ — в порядке речи
    expect(after.parts.map(p => p.rows.length)).toEqual([1, 7, 2, 2, 2, 2, 2])
    expect(after.parts.at(-1).rows.map(r => r.id)).toEqual(['intro_aborted_a', 'intro_aborted_b']) // «Вернуться можно…» между ними — реплика блока ленты, второй раз не озвучивается
    expect([...feed.rows, ...game.rows, ...after.rows].map(r => r.id).sort()).toEqual(INTRO_LINES.map(l => l.id).sort())
    expect(game.parts.some(p => p.title === 'Прочее')).toBe(false)
  })
  it('реплика, которой нет в раскладке, не теряется — уходит в «Прочее» блока игры', () => {
    const blocks = introVoiceBlocks([{ id: 'intro_start' }, { id: 'intro_new_line' }])
    expect(blocks).toHaveLength(1)
    expect(blocks[0].parts.at(-1)).toEqual({ title: 'Прочее', rows: [{ id: 'intro_new_line' }] })
  })
})
