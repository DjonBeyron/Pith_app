import { LADDER_MAX } from './ladderForm.js'
import LadderPicker from './LadderPicker.jsx'
import LadderOwnAdd from './LadderOwnAdd.jsx'
import { CEFR_CREDIT } from './cefr/loadCefr.js'

// «Ещё действия» раздела «Первая игра новичка» — всё второстепенное под одной кнопкой: добавить слово (из фраз или своё),
// заменить список (готовый набор, автоподбор, пустой), убрать свою лесенку, загрузить заново. f — useLadderForm.
function Act({ label, note, testid, onClick, disabled, danger = false }) {
  return (
    <div className="ldAct">
      <button type="button" className={danger ? 'aeRefresh ldAlt ldDanger' : 'aeRefresh ldAlt'} onClick={onClick} disabled={disabled} data-testid={testid}>{label}</button>
      <span className="ldActNote">{note}</span>
    </div>
  )
}

export default function LadderMore({ f, open, onToggle }) {
  const full = f.rows.length >= LADDER_MAX
  return (
    <div className="ldMoreWrap">
      <button type="button" className="ldFold" aria-expanded={open} onClick={onToggle} data-testid="ladder-more">Ещё действия {open ? '▴' : '▾'}</button>
      {open && (
        <div className="ldMorePanel" data-testid="ladder-more-panel">
          {f.editing && (full
            ? <p className="ldActNote" data-testid="ladder-full">В списке уже {LADDER_MAX} слов. Чтобы добавить другое, убери одно: ✎ у слова → «✕ убрать».</p>
            : (
              <div className="ldMore">
                <LadderPicker pool={f.pool} rows={f.rows} edit={f.edit} disabled={f.busy} />
                <LadderOwnAdd rows={f.rows} edit={f.edit} cefr={f.cefr} disabled={f.busy} />
              </div>
            ))}
          {f.editing && <Act label="Заменить готовым набором (15 слов)" note="Подобранные слова от простых к трудным." testid="ladder-use-preset" onClick={f.takePreset} disabled={f.busy} />}
          <Act label={f.editing ? 'Заменить автоподбором из фраз' : 'Взять автоподбор из фраз'} note={f.now.ok ? 'Слова из твоих опубликованных фраз — те, что игра подобрала бы сама.' : 'Пока недоступно: в опубликованных фразах меньше шести годных слов.'} testid="ladder-use-auto" onClick={f.takeAuto} disabled={f.busy || !f.now.ok} />
          {!f.editing && <Act label="Собрать с пустого списка" note="Вписать все слова самому, по одному." testid="ladder-start-empty" onClick={f.startEmpty} disabled={f.busy} />}
          {f.hasSaved && <Act label="Убрать свою лесенку" note="Игра снова будет подбирать слова сама." testid="ladder-reset" onClick={f.resetToAuto} disabled={f.busy} danger />}
          <Act label="Загрузить заново" note="Перечитать слова и озвучку с сервера." testid="ladder-reload" onClick={f.reload} disabled={f.busy} />
          <p className="ldCredit">{CEFR_CREDIT}</p>
        </div>
      )}
    </div>
  )
}
