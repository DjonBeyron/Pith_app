import { describe, it, expect } from 'vitest'
import { buildBatchPlan } from './batchGenPlan.js'
import { makeReleaser } from './fileRelease.js'

const audio = (id, seq, file_id, text = 'Hi') => ({ id, seq, type: 'audio', typeData: { audio: { text, file_id } } })
const nodes = [audio('a1', 1, 'f1'), audio('a2', 2, null), audio('a3', 3, 'f3'), audio('a4', 4, 'f3'), audio('a5', 5, 'f5', ''),
  { id: 'p', seq: 6, type: 'photo', typeData: { photo: { file_id: 'fp', imagePrompt: 'sun' } } }]

describe('план «переозвучить всё»', () => {
  it('включает озвученные, пустой текст с файлом не трогает, фото не включает', () => {
    const plan = buildBatchPlan(nodes, null, { redo: true })
    expect(plan.items.map(i => i.key)).toEqual(['a1', 'a2', 'a3', 'a4'])
    expect(plan.items[0]).toMatchObject({ replace: true, oldFileId: 'f1' })
    expect(plan.photoTotal).toBe(0)
  })
  it('обычный план озвученное пропускает', () => {
    expect(buildBatchPlan(nodes).items.map(i => i.key)).toEqual(['a2'])
  })
})

describe('makeReleaser', () => {
  const items = buildBatchPlan(nodes, null, { redo: true }).items
  it('старый файл отдаётся на удаление при замене; без старого — null', () => {
    const rel = makeReleaser(nodes, items)
    expect(rel(items[0], 'n1')).toBe('f1')
    expect(rel(items[1], 'n2')).toBeNull()
  })
  it('общий файл удаляется только после замены у всех, кто на него ссылается', () => {
    const rel = makeReleaser(nodes, items)
    expect(rel(items[2], 'n3')).toBeNull()
    expect(rel(items[3], 'n4')).toBe('f3')
  })
  it('ссылка вне плана держит файл', () => {
    const ns = [...nodes, { id: 'x', seq: 9, type: 'photo', typeData: { photo: { file_id: 'f1' } } }]
    const rel = makeReleaser(ns, items)
    expect(rel(items[0], 'n1')).toBeNull()
  })
  it('тот же id не удаляется', () => {
    expect(makeReleaser(nodes, items)(items[0], 'f1')).toBeNull()
  })
})
