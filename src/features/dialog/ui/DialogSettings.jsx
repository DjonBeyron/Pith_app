import { memo, useState } from 'react'

// Настройки сцены финала (владелец 2026-12-03): мелкая кнопка ⚙ рядом с логом, в столбике админа. Пока один режим: «перевод — вся фраза»: тап по любому слову Мии даёт перевод
// реплики целиком, а не слова. Выбор хранится на устройстве (localStorage) и читается экраном при открытии сцены.
const KEY = 'pithy_dlg_tr_line_v1'
export function readTrLine() { try { return globalThis.localStorage?.getItem(KEY) === '1' } catch { return false } } // eslint-disable-line react-refresh/only-export-components
function writeTrLine(on) { try { globalThis.localStorage?.setItem(KEY, on ? '1' : '0') } catch { /* нет хранилища */ } }

function DialogSettings({ trLine, onTrLine }) {
  const [open, setOpen] = useState(false)
  return (
    <>
      <button type="button" className="dlgAdminBtn dlgSetBtn" onClick={() => setOpen(o => !o)} aria-label="Настройки сцены" aria-expanded={open} title="Настройки сцены" data-testid="dialog-settings">⚙</button>
      {open && (
        <div className="dlgAdminCard dlgSetCard" role="dialog" aria-label="Настройки сцены">
          <b>Настройки сцены</b>
          <label className="dlgSetRow">
            <input type="checkbox" checked={trLine} onChange={e => { writeTrLine(e.target.checked); onTrLine(e.target.checked) }} data-testid="dialog-set-trline" />
            <span>Тап по слову — перевод всей фразы (а не слова)</span>
          </label>
          <button type="button" className="dlgSetClose" onClick={() => setOpen(false)}>Закрыть</button>
        </div>
      )}
    </>
  )
}

export default memo(DialogSettings)
