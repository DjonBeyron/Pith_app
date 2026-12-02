import { describe, it, expect } from 'vitest'
import { validateDialog, reachable, nextIds } from './dialogModel.js'
import { MIKAFE } from './mikafeSample.js'

const clone = () => JSON.parse(JSON.stringify(MIKAFE))
const errors = d => validateDialog(d).filter(p => p.level === 'error')
const warns = d => validateDialog(d).filter(p => p.level === 'warn')

describe('validateDialog', () => {
  it('эталонный диалог «Микафе» чист: ни ошибок, ни предупреждений', () => {
    expect(validateDialog(MIKAFE)).toEqual([])
  })
  it('все ходы достижимы, ветки «why», «more», «bigbill» тоже', () => {
    expect([...reachable(MIKAFE)].sort()).toEqual(MIKAFE.turns.map(t => t.id).sort())
  })
  it('русский в репликах Мии — ошибка', () => {
    const d = clone()
    d.turns[0].ask = ['Привет!']
    expect(errors(d).map(p => p.text).join()).toMatch(/русский/)
  })
  it('несуществующий next и нет целевого интента — ошибки', () => {
    const d = clone()
    d.turns[0].next = 'nowhere'
    d.turns.find(t => t.id === 'taste').intents.forEach(i => { delete i.target })
    const t = errors(d).map(p => p.text).join('|')
    expect(t).toMatch(/нет/)
    expect(errors(d).some(p => p.path === 'turns' && /target/.test(p.text))).toBe(true)
  })
  it('вопрос раскрывает целевую фразу — предупреждение', () => {
    const d = clone()
    d.turns[1].ask = ["Say I'm trying to please both!"]
    expect(warns(d).some(p => /раскрывает/.test(p.text))).toBe(true)
  })
  it('слово модуля, которого нет в диалоге, — предупреждение', () => {
    const d = clone()
    d.target.words.push('umbrella')
    expect(warns(d).some(p => /umbrella/.test(p.text))).toBe(true)
  })
  it('ход без картинки и недостижимый ход — предупреждения', () => {
    const d = clone()
    delete d.turns[0].visual
    d.turns.push({ id: 'lost', ask: ['Hello?'], intents: [{ id: 'x', say: 'hello' }] })
    const w = warns(d).map(p => p.text).join('|')
    expect(w).toMatch(/картинки/)
    expect(w).toMatch(/недостижим/)
  })
  it('битый шаблон и нет хода-переноса', () => {
    const d = clone()
    d.turns[0].intents[0].say = '(a|b'
    for (const t of d.turns) for (const i of t.intents) delete i.transfer
    expect(errors(d).some(p => /шаблон/.test(p.text))).toBe(true)
    expect(warns(d).some(p => /перенос/.test(p.text))).toBe(true)
  })
  it('не диалог вовсе', () => {
    expect(errors(null)).toHaveLength(1)
    expect(errors({ format: 'pit-dialog', v: 1, turns: [] })[0].path).toBe('turns')
  })
})

describe('nextIds', () => {
  it('собирает переходы хода и интентов, включая правила со счётчиком', () => {
    const dessert = MIKAFE.turns.find(t => t.id === 'dessert')
    expect(nextIds(dessert).sort()).toEqual(['bigbill', 'bill', 'more', 'why'])
  })
})
