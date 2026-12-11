import { describe, it, expect } from 'vitest'
import { loadFinalNotes, saveFinalNotes, makeNote, buildFinalNotes, notesComment, notesKey } from './finalNotes.js'

const store = () => { const m = new Map(); return { getItem: k => m.get(k) ?? null, setItem: (k, v) => m.set(k, v), removeItem: k => m.delete(k), m } }
const D = { id: 'mikafe', title: 'Микафе', turns: [] }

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
