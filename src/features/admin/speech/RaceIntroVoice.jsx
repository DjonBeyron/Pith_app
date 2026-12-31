import { useState } from 'react'
import { createPortal } from 'react-dom'
import PolishSettings from './PolishSettings.jsx'
import { voiceCount, missingRows } from './raceVoiceTable.js'
import { introVoiceBlocks } from './introVoiceBlocks.js'

// Админ → «Голос», САМЫЙ ВЕРХ вкладки (просьбы владельца 2026-12-31: «знакомство — в самый верх», «нужен отдельно блок,
// связанный с приглашением в игру… там всё вперемешку»). Два отдельных блока: «Приглашение Пита в ленте» и «Первая игра
// новичка»; внутри — подзаголовки по моменту и реплики в порядке, как Пит их говорит (introVoiceBlocks.js).
// Данные и озвучка — те же, что у таблицы «Озвучка Пита» (useRaceVoiceTable): rows — группа intro, row — отрисовка строки.
// slot — DOM-узел наверху вкладки (RaceBlock.jsx); пока его нет, блоки не рисуются.
export default function RaceIntroVoice({ rows, row, voice, off = false, slot }) {
  const [open, setOpen] = useState({})
  if (!slot || !rows.length) return null
  return createPortal(
    introVoiceBlocks(rows).map(b => {
      const count = voiceCount(b.rows), missing = missingRows(b.rows)
      return (
        <PolishSettings key={b.id} title={b.title} open={!!open[b.id]} onToggle={() => setOpen(o => ({ ...o, [b.id]: !o[b.id] }))} testid={`rv-${b.id}`}
          summary={`озвучено ${count.done} из ${count.total}${missing.length ? ` · НЕ озвучено ${missing.length}` : ''}`}>
          <div className="rvTop">
            <span>{b.hint}</span>
            <button type="button" className="aspChip" disabled={off || !missing.length} onClick={() => voice(missing)} data-testid={`rv-${b.id}-voice-missing`}>{missing.length ? `Озвучить недостающие (${missing.length})` : 'Всё озвучено'}</button>
          </div>
          {b.parts.map(p => (
            <div key={p.title}>
              <h4 className="rvGroup">{p.title}</h4>
              <ul className="rvList">{p.rows.map(row)}</ul>
            </div>
          ))}
        </PolishSettings>
      )
    }),
    slot,
  )
}
