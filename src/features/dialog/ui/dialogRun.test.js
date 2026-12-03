import { describe, it, expect } from 'vitest'
import { initialRun, runPhase, advance, onHeard, onHelp, onRepeat, helpHistory } from './dialogRun.js'
import { dialogSayData, dialogVerdict } from './dialogSayData.js'
import { miaScene } from './miaScene.js'
import { MIKAFE } from '../engine/mikafeSample.js'

// проиграть очередь реплик до конца (как делает экран: Мия / Пит дозвучали)
const speakAll = r => { let cur = r; while (runPhase(cur) === 'speaking') cur = advance(cur, cur.idx); return cur }

describe('dialogRun: очередь реплик и фазы', () => {
  it('диалог начинается репликой Мии: сначала «говорят», потом ждём ответа', () => {
    const r = initialRun(MIKAFE, { seed: 0 })
    expect(runPhase(r)).toBe('speaking')
    expect(r.npc.text).toMatch(/Mikafe/)
    expect(r.npcKey).toBe(1)
    expect(runPhase(speakAll(r))).toBe('listening')
  })
  it('пока Мия говорит, ответы и помощь не принимаются', () => {
    const r = initialRun(MIKAFE)
    expect(onHeard(r, MIKAFE, 'a pizza please')).toBe(r)
    expect(onHelp(r, MIKAFE)).toBe(r)
    expect(onRepeat(r, MIKAFE)).toBe(r)
  })
  it('повторный и чужой advance игнорируются', () => {
    const r = initialRun(MIKAFE)
    expect(advance(r, 5)).toBe(r)
    const once = advance(r, 0)
    expect(advance(once, 0)).toBe(once)
  })
  it('ответ → реакция Мии и вопрос следующего хода (две реплики Мии, у каждой свой ключ сцены)', () => {
    const listening = speakAll(initialRun(MIKAFE))
    const r = onHeard(listening, MIKAFE, 'a pizza please')
    expect(r.queue.map(l => l.kind)).toEqual(['react', 'ask'])
    expect(r.npcKey).toBe(listening.npcKey + 1)
    const second = advance(r, 0)
    expect(second.npc.kind).toBe('ask')
    expect(second.npcKey).toBe(r.npcKey + 1)
  })
  it('подсказка Пита: кружок Пита, Мия остаётся на экране с прежней репликой', () => {
    let r = speakAll(initialRun(MIKAFE))
    for (const a of ['a pizza please', 'large', 'both']) r = speakAll(onHeard(r, MIKAFE, a))
    const keyBefore = r.npcKey
    const h = onHelp(r, MIKAFE)
    expect(h.queue.map(l => l.who)).toEqual(['coach', 'coach'])
    expect(h.npcKey).toBe(keyBefore)
    expect(runPhase(speakAll(h))).toBe('listening')
  })
  it('весь разговор копится в log (для админа), ответ ученика записан вместе с решением режиссёра', () => {
    let r = speakAll(initialRun(MIKAFE))
    r = onHeard(r, MIKAFE, 'pizza please')
    const you = r.log.find(l => l.who === 'you')
    expect(you).toMatchObject({ text: 'pizza please', kind: 'intent', intent: 'pizza' })
    expect(r.log.find(l => l.kind === 'recast')).toBeTruthy() // артикль не правили, Мия повторила верно
  })
  it('идеальный проход доводит до done и не принимает больше ответов', () => {
    let r = speakAll(initialRun(MIKAFE))
    for (const a of ['a pizza please', 'large', 'both', "I'm trying to please both", 'cola', "no thanks I'm trying to save money", "I'm trying to please both", 'thank you']) r = speakAll(onHeard(r, MIKAFE, a))
    expect(runPhase(r)).toBe('done')
    expect(onHeard(r, MIKAFE, 'hello')).toBe(r)
  })
})

describe('dialogSayData / dialogVerdict', () => {
  it('закрытый словарь хода и проверка «что-то сказали»', () => {
    const d = dialogSayData(MIKAFE.turns.find(t => t.id === 'both'))
    expect(d.open).toBe(false)
    expect(d.grammar).toContain("i'm trying to please both")
    expect(d.judge(['  hmm  [unk] ']).heard).toBe('hmm')
    expect(dialogVerdict(['']).passed).toBe(false)
    expect(dialogVerdict([]).heard).toBe('')
  })
  it('ход с открытым шаблоном — системное распознавание без словаря', () => {
    const d = dialogSayData({ intents: [{ id: 'x', say: 'i like **' }] })
    expect(d).toMatchObject({ open: true, grammar: [] })
  })
})

describe('miaScene', () => {
  it('одиночная сцена Мии с репликой и озвучкой', () => {
    const s = miaScene({ text: 'Hello!', ru: 'Привет!', audio: 'https://media.example.com/a.mp3' })
    expect(s.characters.b).toBeUndefined()
    expect(s.characters.a.skin).toBe('mia2')
    expect(s.timeline).toHaveLength(1)
    expect(s.timeline[0]).toMatchObject({ who: 'a', text: 'Hello!', translation: 'Привет!' })
    expect(s.options.display).toBe('text')
  })
})

describe('helpHistory: чат с Питом за весь диалог', () => {
  it('просьбы ученика справа, реплики Пита слева, история не обнуляется ответами', () => {
    let r = speakAll(initialRun(MIKAFE))
    for (const a of ['a pizza please', 'large', 'both']) r = speakAll(onHeard(r, MIKAFE, a))
    r = speakAll(onHelp(r, MIKAFE))
    r = speakAll(onHelp(r, MIKAFE))
    expect(helpHistory(r.log).map(m => `${m.side}:${m.kind}`)).toEqual(['me:help', 'pit:tease', 'pit:hint', 'me:help', 'pit:tease', 'pit:hint'])
    r = speakAll(onHeard(r, MIKAFE, "I'm trying to please both"))
    expect(helpHistory(r.log)).toHaveLength(6)
  })
  it('«Pit help» голосом тоже попадает в историю как просьба', () => {
    let r = speakAll(initialRun(MIKAFE))
    r = speakAll(onHeard(r, MIKAFE, 'Pit help'))
    expect(helpHistory(r.log)[0]).toEqual({ side: 'me', text: 'Пит, помоги', kind: 'help' })
    expect(helpHistory(r.log).some(m => m.side === 'pit')).toBe(true)
  })
  it('без помощи история пуста', () => {
    expect(helpHistory(initialRun(MIKAFE).log)).toEqual([])
  })
})
