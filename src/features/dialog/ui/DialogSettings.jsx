import { memo, useState } from 'react'
import { soundOn, setSoundOn } from './dialogSound.js'
import { mouthShift, setMouthShift } from './dialogBufferAudio.js'

// Настройки сцены финала (владелец 2026-12-03): мелкая кнопка ⚙ рядом с логом, в столбике админа. Пока один режим: «перевод — вся фраза»: тап по любому слову Мии даёт перевод
// реплики целиком, а не слова. Выбор хранится на устройстве (localStorage) и читается экраном при открытии сцены.
const KEY = 'pithy_dlg_tr_line_v1'
export function readTrLine() { try { return globalThis.localStorage?.getItem(KEY) === '1' } catch { return false } } // eslint-disable-line react-refresh/only-export-components
function writeTrLine(on) { try { globalThis.localStorage?.setItem(KEY, on ? '1' : '0') } catch { /* нет хранилища */ } }

function DialogSettings({ trLine, onTrLine }) {
  const [open, setOpen] = useState(false)
  const [snd, setSnd] = useState(() => ({ mic: soundOn('mic'), loud: soundOn('loud'), clean: soundOn('clean') })) // звук «как в игре» (dialogSound.js): действует со следующего открытия сцены
  const [shift, setShift] = useState(mouthShift) // ручной сдвиг рта и печати относительно звука на этом устройстве, мс (действует сразу)
  const flip = name => e => { setSoundOn(name, e.target.checked); setSnd(v => ({ ...v, [name]: e.target.checked })) }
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
          <label className="dlgSetRow">
            <input type="checkbox" checked={snd.mic} onChange={flip('mic')} data-testid="dialog-set-gamemic" />
            <span>Микрофон как в игре (без эхоподавления, одна сессия)</span>
          </label>
          <label className="dlgSetRow">
            <input type="checkbox" checked={snd.loud} onChange={flip('loud')} data-testid="dialog-set-gameloud" />
            <span>Громкость голосов как в игре</span>
          </label>
          <label className="dlgSetRow">
            <input type="checkbox" checked={snd.clean} onChange={flip('clean')} data-testid="dialog-set-clean" />
            <span>Голоса без обработки (чистый тембр; снять — громче, но «пережато»)</span>
          </label>
          <div className="dlgSetRow" data-testid="dialog-set-shift">
            <button type="button" className="dlgSetClose" onClick={() => setShift(setMouthShift(shift - 20))} aria-label="Рот раньше">−20</button>
            <span>Сдвиг рта: {shift > 0 ? '+' : ''}{shift} мс («+» — рот позже звука)</span>
            <button type="button" className="dlgSetClose" onClick={() => setShift(setMouthShift(shift + 20))} aria-label="Рот позже">+20</button>
          </div>
          <button type="button" className="dlgSetClose" onClick={() => setOpen(false)}>Закрыть</button>
        </div>
      )}
    </>
  )
}

export default memo(DialogSettings)
