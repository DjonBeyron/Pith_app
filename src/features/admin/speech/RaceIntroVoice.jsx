import { useState } from 'react'
import { createPortal } from 'react-dom'
import PolishSettings from './PolishSettings.jsx'
import { voiceCount, missingRows, unvoicedFirst } from './raceVoiceTable.js'

// Админ → «Голос», САМЫЙ ВЕРХ вкладки (просьба владельца 2026-12-31): «Знакомство» — реплики Пита для нового человека
// (слайд-приглашение в ленте и первая игра; каталог pitrace/intro/introLines.js). Данные и озвучка — те же, что у таблицы
// «Озвучка Пита» (useRaceVoiceTable): rows — группа intro, row — отрисовка строки, voice — озвучить список.
// slot — DOM-узел наверху вкладки (RaceBlock.jsx); пока его нет, блок не рисуется.
export default function RaceIntroVoice({ rows, row, voice, off = false, slot }) {
  const [open, setOpen] = useState(false)
  if (!slot || !rows.length) return null
  const count = voiceCount(rows), missing = missingRows(rows)
  return createPortal(
    <PolishSettings title="Знакомство — Пит для нового человека" open={open} onToggle={() => setOpen(v => !v)} testid="rv-intro-block"
      summary={`озвучено ${count.done} из ${count.total}${missing.length ? ` · НЕ озвучено ${missing.length}` : ''}`}>
      <div className="rvTop">
        <span>Слайд-приглашение в ленте и первая игра. Озвучено {count.done} из {count.total}</span>
        <button type="button" className="aspChip" disabled={off || !missing.length} onClick={() => voice(missing)} data-testid="rv-intro-voice-missing">Озвучить недостающие{missing.length ? ` (${missing.length})` : ''}</button>
      </div>
      <ul className="rvList" data-testid="rv-intro">{unvoicedFirst(rows).map(row)}</ul>
    </PolishSettings>,
    slot,
  )
}
