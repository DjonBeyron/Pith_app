import { describe, it, expect } from 'vitest'
import { validateDialog, reachable, nextIds, canSkip, looseWords, revealsTarget, isChoiceQuestion } from './dialogModel.js'
import { MIKAFE } from './mikafeSample.js'

const clone = () => JSON.parse(JSON.stringify(MIKAFE))
const errors = d => validateDialog(d).filter(p => p.level === 'error')
const warns = d => validateDialog(d).filter(p => p.level === 'warn')

describe('validateDialog', () => {
  it('эталонный диалог «Микафе» чист: ни ошибок, ни предупреждений', () => {
    expect(validateDialog(MIKAFE)).toEqual([])
  })
  it('все ходы достижимы, ветки «why», «bigbill», «recall» тоже', () => {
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
    for (const t of d.turns) for (const i of t.intents) delete i.target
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
  it('перенос и цель обязательны на любом пути: обход ловится замечанием', () => {
    expect(canSkip(MIKAFE, 'target')).toBe(false)
    expect(canSkip(MIKAFE, 'transfer')).toBe(false)
    const d = clone()
    delete d.turns.find(t => t.id === 'bigbill').intents.find(i => i.id === 'sure').retry // «да, беру торт» снова двигает сцену — перенос можно обойти
    expect(warns(d).some(p => /минуя перенос/.test(p.text))).toBe(true)
    const e = clone()
    e.turns.find(t => t.id === 'both').intents.find(i => i.id === 'justno').retry = false // «нет» принято как ответ — цель можно не сказать
    e.turns.find(t => t.id === 'recall').intents.find(i => i.id === 'friends').retry = false
    expect(warns(e).some(p => /не сказав целевую фразу/.test(p.text))).toBe(true)
  })
  it('слова целевой фразы должны звучать и отдельно от неё: пропавшее слово — замечание', () => {
    expect(looseWords(MIKAFE, ['i', 'am', 'trying', 'to', 'please', 'both'])).toEqual([])
    expect(looseWords(MIKAFE, ['i', 'am', 'trying', 'to', 'please', 'everyone'])).toEqual(['everyone'])
    const d = clone()
    d.target.phrase = "I'm trying to please everyone"
    expect(warns(d).some(p => /нигде не звучат отдельно от неё: everyone/.test(p.text))).toBe(true)
  })
  it('не диалог вовсе', () => {
    expect(errors(null)).toHaveLength(1)
    expect(errors({ format: 'pit-dialog', v: 1, turns: [] })[0].path).toBe('turns')
  })
})

describe('nextIds', () => {
  it('собирает переходы хода и интентов, включая правила со счётчиком', () => {
    const dessert = MIKAFE.turns.find(t => t.id === 'dessert')
    expect(nextIds(dessert).sort()).toEqual(['bigbill', 'recall', 'why'])
  })
  it('целевой ход вопросом-выбором, эхо с готовой фразой, нет картинок для переноса, неизвестный pickIntent — замечания', () => {
    const d = JSON.parse(JSON.stringify(MIKAFE))
    const both = d.turns.find(t => t.id === 'both')
    both.ask = [{ text: 'Cheese or pepperoni?', ru: 'x' }]
    both.intents.find(i => i.id === 'friends').react = [{ text: 'Ah, you are trying to please both, right?', ru: 'x' }]
    for (const id of ['why', 'bigbill']) d.turns.find(t => t.id === id).visual = { kind: 'cake', items: ['cake'] }
    d.turns.find(t => t.id === 'drink').pickIntent = 'nope'
    const texts = validateDialog(d).map(p => p.text).join(' | ')
    expect(texts).toMatch(/вопросом-выбором/)
    expect(texts).toMatch(/произносит целевую фразу за ученика/)
    expect(texts).toMatch(/слова для переноса нигде не показаны/)
    expect(texts).toMatch(/ответа «nope» в ходе нет/)
  })
  it('пересказ на «почти верно» (nearRecast) может содержать фразу — это второй шаг после побуждения; побуждение — нет', () => {
    const d = JSON.parse(JSON.stringify(MIKAFE))
    expect(validateDialog(d)).toEqual([])
    d.turns.find(t => t.id === 'both').intents.find(i => i.target).nearPrompt = [{ text: 'You are trying to please both?', ru: 'x' }]
    expect(validateDialog(d).map(p => p.path).join()).toMatch(/nearPrompt/)
    expect(revealsTarget(['you', 'are', 'trying', 'to', 'please', 'both'], ['i', 'am', 'trying', 'to', 'please', 'both'])).toBe(true)
    expect(isChoiceQuestion('Why not just one?')).toBe(false)
    expect(isChoiceQuestion('Cheese? Pepperoni?')).toBe(true)
  })
})
