import { CEFR, levelLabel, moveRow, removeRow, setRowLevel } from './ladderForm.js'
import LadderVoice from './LadderVoice.jsx'

// Раскрытая строка слова («Изменить»): уровень A1–B2 с подсказкой словаря, место в списке (↑ ↓), убрать; у своего слова — отдельно
// послушать слово и перевод и озвучить только его (LadderVoice.jsx). r — строка для показа, i — её место, last — последняя ли.
export default function LadderRowEdit({ r, i, last, edit, voice, disabled = false }) {
  return (
    <div className="ldEdit" data-testid="ladder-row-edit">
      <div className="ldEditLine">
        <span className="ldEditLabel">Уровень</span>
        <div className="ldLevels" role="group" aria-label={`Уровень слова ${r.word}`}>
          {CEFR.map(l => (
            <button key={l} type="button" className={l === r.level ? 'ldLvl ldLvlOn' : 'ldLvl'} aria-pressed={l === r.level} disabled={disabled} onClick={() => edit(rows => setRowLevel(rows, i, l))}>{levelLabel(l)}</button>
          ))}
        </div>
      </div>
      {r.dict !== undefined && <div className="ldMod" data-testid="ladder-dict">{r.dict ? `по словарю: ${r.dict}${r.dict === r.level ? '' : ` · выбрано ${levelLabel(r.level)}`}` : 'в словаре уровней нет — уровень на твой выбор'}</div>}
      <div className="ldEditLine">
        <span className="ldEditLabel">Место</span>
        <div className="ldMoves">
          <button type="button" className="ldBtn" aria-label={`Поднять ${r.word} выше`} disabled={disabled || i === 0} onClick={() => edit(rows => moveRow(rows, i, -1))}>↑</button>
          <button type="button" className="ldBtn" aria-label={`Опустить ${r.word} ниже`} disabled={disabled || last} onClick={() => edit(rows => moveRow(rows, i, 1))}>↓</button>
          <button type="button" className="ldBtn ldDel" aria-label={`Убрать ${r.word}`} disabled={disabled} onClick={() => edit(rows => removeRow(rows, i))}>✕ убрать</button>
        </div>
      </div>
      {r.moduleTitle && <div className="ldMod">из фразы «{r.moduleTitle}»</div>}
      {r.own && <div className="ldMod"><span className="ldOwn">своё</span> слово не из фраз: после игры в «Мою память» не попадает</div>}
      {voice && r.own && <LadderVoice row={r} voice={voice} disabled={disabled} />}
    </div>
  )
}
