import { describe, it, expect } from 'vitest'
import { buildStats, turnLabel } from './dialogStats.js'
import { reportData } from './dialogChatText.js'
import { initialRun, runPhase, advance, onHeard, onHelp } from './dialogRun.js'
import { summarize } from '../engine/dialogDirector.js'
import { MIKAFE } from '../engine/mikafeSample.js'

const speakAll = r => { let cur = r; while (runPhase(cur) === 'speaking') cur = advance(cur, cur.idx); return cur }
const play = (...steps) => steps.reduce((r, s) => speakAll(s === 'help' ? onHelp(r, MIKAFE) : onHeard(r, MIKAFE, s)), speakAll(initialRun(MIKAFE)))
const stats = r => buildStats(r.log, summarize(r.game), MIKAFE)

describe('buildStats: настоящая статистика', () => {
  it('идеальный проход: без помощи, без неточностей, обе фразы сами', () => {
    const s = stats(play('a pizza please', 'large', 'both', "I'm trying to please both", 'cola', "no thanks I'm trying to save money", 'thank you'))
    expect(s).toMatchObject({ helps: 0, helpTurns: [], inexact: [], unclear: 0, skipped: [], omitted: [], goals: { target: 0, transfer: 0 } })
  })
  it('сколько раз обращались к Питу и на каких вопросах', () => {
    const s = stats(play('a pizza please', 'large', 'both', 'help', 'help', "I'm trying to please both"))
    expect(s.helps).toBe(2)
    expect(s.helpTurns).toEqual(['про твою фразу'])
    expect(s.goals.target).toBe(2) // ступень помощи на момент ответа
  })
  it('неточно: что сказали и чего не хватило (неверная форма фразы)', () => {
    const s = stats(play('a pizza please', 'large', 'both', "I'm try to please both"))
    expect(s.inexact).toHaveLength(1)
    expect(s.inexact[0]).toMatchObject({ turn: 'про твою фразу', heard: "I'm try to please both" })
    expect(s.inexact[0].missed).toContain('trying')
  })
  it('пропущено: ход, который Пит проговорил сам после неудач; Мия не расслышала', () => {
    const s = stats(play('a pizza please', 'large', 'both', 'banana', 'bicycle', 'cloud'))
    expect(s.skipped).toEqual(['про твою фразу'])
    expect(s.unclear).toBe(3)
    expect(s.goals.target).toBeNull()
  })
  it('артикль, пропущенный в ответах', () => {
    expect(stats(play('pizza please')).omitted).toEqual(['a'])
  })
  it('пропущенные слова эталона доходят до статистики и до данных картинки Пита', () => {
    const r = play('pizza please', 'large', 'both', "I'm trying to please both", 'cola', "no thanks trying save money", 'thank you')
    const s = stats(r)
    expect(s.gaps.map(g => g.heard)).toContain('pizza please')
    const g = s.gaps.find(x => x.heard === 'pizza please')
    expect(g.words.filter(x => x.miss).map(x => x.w)).toEqual(['a'])
    const d = reportData({ stats: s, summary: summarize(r.game), dialog: MIKAFE })
    expect(d.gaps.length).toBeGreaterThan(0)
    expect(d.gaps[0].words.map(x => x.w).join(' ')).toBe('a pizza please')
  })
  it('сказано всё слова в слово — пропусков нет', () => {
    expect(stats(play('a pizza please', 'large')).gaps).toEqual([])
  })
  it('подпись хода: своя (label) или по роли', () => {
    expect(turnLabel({ turns: [{ id: 'x', label: 'про друзей' }] }, 'x')).toBe('про друзей')
    expect(turnLabel(MIKAFE, 'drink')).toBe('про напиток')
    expect(turnLabel({ turns: [{ id: 'z', role: 'choice' }] }, 'z')).toBe('на вопросе с выбором')
    expect(turnLabel(MIKAFE, 'nope')).toBe('в разговоре')
  })
})
