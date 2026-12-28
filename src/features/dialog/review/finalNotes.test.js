import { describe, it, expect } from 'vitest'
import { loadFinalNotes, saveFinalNotes, makeNote, buildFinalNotes, notesComment, notesKey } from './finalNotes.js'

const store = () => { const m = new Map(); return { getItem: k => m.get(k) ?? null, setItem: (k, v) => m.set(k, v), removeItem: k => m.delete(k), m } }
const D = { id: 'mikafe', title: 'Микафе', scene: { npc: 'mia' }, turns: [] }

describe('замечания «Разбора» финала', () => {
  it('хранятся по id диалога; пустой список стирает запись', () => {
    const s = store(), n = makeNote({ visit: 1, ref: 'ask:size', turn: 'size', who: 'mia', kind: 'ask', quote: 'Small or large?', path: ['Hello'] }, '', 'слишком быстро')
    saveFinalNotes('mikafe', [n], s)
    expect(loadFinalNotes('mikafe', s)).toEqual([n]); expect(loadFinalNotes('other', s)).toEqual([])
    saveFinalNotes('mikafe', [], s); expect(s.m.has(notesKey('mikafe'))).toBe(false)
    expect(loadFinalNotes('x', { getItem: () => '{broken' })).toEqual([])
  })
  it('файл для GitHub: замечания по порядку, где и к чему, путь, диалог целиком', () => {
    const notes = [makeNote({ visit: 1, ref: 'say:dessert:dessert-no', turn: 'dessert', who: 'you', quote: 'No, thanks', path: ['Hello', 'A pizza, please'] }, 'Другое', 'Мия должна удивиться'), makeNote(null, '', 'сцена всё ещё короткая')]
    const f = buildFinalNotes({ dialog: D, notes })
    expect(f.format).toBe('pithy-final-notes'); expect(f.id).toBe('mikafe'); expect(f.dialog).toBe(D)
    expect(f.notes[0]).toMatchObject({ order: 1, ref: 'say:dessert:dessert-no', where: 'ход «dessert», ответ ученика', quote: 'No, thanks', path: ['Hello', 'A pizza, please'], template: 'Другое', comment: 'Мия должна удивиться' })
    expect(f.notes[1]).toMatchObject({ order: 2, ref: null, where: 'общее', comment: 'сцена всё ещё короткая' })
    expect(new Set(notes.map(n => n.id)).size).toBe(2)
  })
  it('комментарий к отправке: шапка [финал <id>, разбор] и замечания строками', () => {
    const c = notesComment(D, [makeNote({ visit: 2, ref: 'ask:tea', turn: 'tea', who: 'mia', kind: 'ask', quote: 'Tea?' }, '', 'проще')], 'и ещё слово')
    expect(c.split('\n')).toEqual(['[финал mikafe, разбор] замечаний: 1', '1. визит 2, ход «tea», Мия (ask) — «Tea?»: проще', 'и ещё слово'])
  })
})

describe('правка реплики из окна замечания', () => {
  it('makeNote с правкой хранит «до» и «после», цитата — новая реплика; в файле changed', () => {
    const n = makeNote({ visit: 1, ref: 'ask:size', turn: 'size', who: 'mia', kind: 'ask', quote: 'Small or large?', ru: 'Маленькую или большую?' }, 'Правка без комментария', '', { text: 'Small? Or large?', ru: 'Маленькую? Или большую?' })
    expect(n.before).toEqual({ text: 'Small or large?', ru: 'Маленькую или большую?' }); expect(n.quote).toBe('Small? Or large?'); expect(n.ru).toBeUndefined()
    expect(buildFinalNotes({ dialog: D, notes: [n] }).notes[0]).toMatchObject({ changed: true, before: n.before, after: n.after })
    expect(notesComment(D, [n])).toContain('«Small or large? → Small? Or large?»')
  })
  it('patchLine меняет реплику везде, где она есть, и не трогает исходный диалог', async () => {
    const { patchLine } = await import('./finalNotes.js')
    const d = { id: 'x', turns: [{ id: 'a', ask: [{ text: 'Hi!', ru: 'Привет!' }], intents: [{ id: 'i', ideal: 'Hi!', react: [{ text: 'Sure!', ru: 'Конечно!' }] }] }], side: { again: [{ text: 'Sure!', ru: 'Конечно!' }] } }
    const p = patchLine(d, 'Sure!', { text: 'Of course!', ru: 'Разумеется!' })
    expect(p.turns[0].intents[0].react[0]).toEqual({ text: 'Of course!', ru: 'Разумеется!' }); expect(p.side.again[0].text).toBe('Of course!')
    expect(p.turns[0].ask[0].text).toBe('Hi!'); expect(p.turns[0].intents[0].ideal).toBe('Hi!'); expect(d.turns[0].intents[0].react[0].text).toBe('Sure!')
  })
})

describe('ответ ученика — все формы блоком', () => {
  const at = { visit: 1, ref: 'say:size:small', turn: 'size', who: 'you', quote: 'Small', forms: ['Small', 'A small one'], path: [] }
  it('makeNote хранит forms и after-массив; файл и комментарий их показывают', () => {
    const n = makeNote(at, '', '', ['Small, please', 'A small one'])
    expect(n.forms).toEqual(['Small', 'A small one']); expect(n.after).toEqual(['Small, please', 'A small one']); expect(n.quote).toBe('Small, please')
    expect(buildFinalNotes({ dialog: D, notes: [n] }).notes[0]).toMatchObject({ forms: n.forms, after: n.after, changed: true })
  })
  it('без правки forms сохраняются, after нет; старые заметки без forms работают', () => {
    const n = makeNote(at, 'Другое', 'ок')
    expect(n.forms).toEqual(['Small', 'A small one']); expect(n.after).toBeUndefined()
    const f = buildFinalNotes({ dialog: D, notes: [n, { id: 'old', ref: 'say:a:b', who: 'you', quote: 'Hi', text: 'x' }] })
    expect(f.notes[0].forms).toEqual(['Small', 'A small one']); expect(f.notes[1].forms).toBeUndefined()
  })
})
