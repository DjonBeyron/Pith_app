import { describe, it, expect, vi, beforeEach } from 'vitest'

// Поддельная таблица lessons: одна строка, select с псевдонимами вида `pd:script->pitDialog`, update целиком
const db = vi.hoisted(() => ({ row: null }))
vi.mock('../../shared/api/supabase.js', () => {
  const pick = cols => {
    if (!db.row) return null
    const out = {}
    for (const c of cols.split(',').map(s => s.trim())) {
      const m = c.match(/^(\w+):script->(\w+)$/)
      if (m) out[m[1]] = db.row.script?.[m[2]] ?? null
      else out[c] = db.row[c]
    }
    return JSON.parse(JSON.stringify(out))
  }
  const from = () => ({
    select: cols => ({ eq: () => ({ maybeSingle: async () => ({ data: pick(cols), error: null }) }) }),
    update: patch => ({ eq: () => ({ select: async () => { Object.assign(db.row, JSON.parse(JSON.stringify(patch))); return { data: [{ id: db.row.id }], error: null } } }) }),
  })
  return { supabase: { from } }
})

import { savePitDialog, readPitDialog, dialogPrint } from './dialogApi.js'
import { saveLesson, saveScript } from '../../shared/lib/lessonsApi.js'
import { MIKAFE_EASY } from './engine/mikafeEasy.js'

const NODES = [{ id: 'n1', type: 'text', seq: 1, typeData: { text: { text: '' } } }]

describe('запись финала-диалога на сервер', () => {
  beforeEach(() => { db.row = { id: 'L1', title: 'Финал', script: { nodes: NODES, lessonXp: 5 } } })

  it('пишет диалог в script.pitDialog, ноды урока не трогает, запись перечитана и совпала', async () => {
    await savePitDialog('L1', { ...MIKAFE_EASY, voice: { hi: { url: 'u', duration: 1 } } })
    expect(db.row.script.nodes).toEqual(NODES)
    expect(db.row.script.lessonXp).toBe(5)
    expect(dialogPrint(await readPitDialog('L1'))).toBe(dialogPrint({ ...MIKAFE_EASY, voice: { hi: { url: 'u', duration: 1 } } }))
  })

  it('обычное «Сохранить» канваса (сценарий без pitDialog) диалог не стирает', async () => {
    await savePitDialog('L1', MIKAFE_EASY)
    await saveLesson('L1', { title: 'Финал', script: { nodes: NODES, zones: [], lessonXp: 7 } })
    expect(db.row.script.lessonXp).toBe(7)
    expect(db.row.script.pitDialog?.id).toBe(MIKAFE_EASY.id)
    await saveScript('L1', { nodes: [] })
    expect(db.row.script.pitDialog?.turns?.length).toBe(MIKAFE_EASY.turns.length)
  })

  it('«Убрать из финала» убирает диалог', async () => {
    await savePitDialog('L1', MIKAFE_EASY)
    await savePitDialog('L1', null)
    expect('pitDialog' in db.row.script).toBe(false)
    expect(await readPitDialog('L1')).toBe(null)
  })

  it('сервер не принял запись — ошибка, а не «успех»', async () => {
    db.row = null
    await expect(savePitDialog('L1', MIKAFE_EASY)).rejects.toThrow('не найден')
  })
})
