// Загрузка диалога из JSON для вкладки «Финал» канваса: принимает сам диалог (`format: 'pit-dialog'`) или обёртку с ним (`{ pitDialog }` — как в script урока, `{ final: { pitDialog } }` —
// файл модуля целиком, `{ dialog }` — файл замечаний из ветки logs: pithy-final-notes-<id>.json). Возвращает диалог + замечания линтера; битый JSON / не диалог — понятная ошибка. Чистая функция.
import { validateDialog } from './engine/dialogModel.js'
import { migrateDialog } from './data/migrateDialog.js'

/** @returns {{ dialog: object|null, error: string|null, problems: object[] }} */
export function parseDialogJson(text, opts = {}) { // opts.takenIds — id финалов других уроков: занятый id — ошибка линтера
  const src = String(text ?? '').trim()
  if (!src) return { dialog: null, error: null, problems: [] }
  let raw
  try { raw = JSON.parse(src) } catch (e) { return { dialog: null, error: `JSON не читается: ${e.message}`, problems: [] } }
  const dialog = [raw, raw?.pitDialog, raw?.final?.pitDialog, raw?.script?.pitDialog, raw?.dialog].find(d => d && typeof d === 'object' && d.format === 'pit-dialog') ?? null
  if (!dialog) return { dialog: null, error: 'Это не диалог: нужен объект с format «pit-dialog» (или обёртка с полем pitDialog / dialog)', problems: [] }
  const current = migrateDialog(dialog)
  return { dialog: current, error: null, problems: validateDialog(current, opts) }
}
