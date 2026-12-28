import { describe, it, expect } from 'vitest'
import { parseDialogJson } from './dialogImport.js'
import { MIKAFE_PARTS } from './engine/mikafeParts.js'

describe('импорт финала из JSON', () => {
  it('принимает сам диалог и обёртки: pitDialog, final.pitDialog, script.pitDialog, dialog (файл замечаний из логов)', () => {
    for (const wrap of [d => d, d => ({ pitDialog: d }), d => ({ final: { pitDialog: d } }), d => ({ script: { pitDialog: d } }), d => ({ notes: [], dialog: d })]) {
      const r = parseDialogJson(JSON.stringify(wrap(MIKAFE_PARTS)))
      expect(r.error).toBeNull()
      expect(r.dialog.id).toBe('mikafe-pizza')
      expect(r.problems).toEqual([])
    }
  })
  it('не диалог и битый JSON — понятная ошибка; пустой текст — без ошибки', () => {
    expect(parseDialogJson('{ "format": "pithy-lesson" }').error).toMatch(/не диалог/)
    expect(parseDialogJson('{oops').error).toMatch(/JSON не читается/)
    expect(parseDialogJson('  ')).toEqual({ dialog: null, error: null, problems: [] })
  })
})
