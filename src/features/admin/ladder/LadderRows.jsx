import { CEFR, moveRow, removeRow, setRowLevel } from './ladderForm.js'
import LadderVoice from './LadderVoice.jsx'

// Слова лесенки по порядку игры: уровень (A1–B2), вверх / вниз, убрать. Негодное слово подсвечено, причина — простыми словами.
// view — строки для показа (ladderForm.viewRows); edit(fn) — правка списка; без edit — список только для чтения.
// У своего слова (нет в модулях) — пометка «своё» и озвучка (LadderVoice.jsx); под уровнем — что говорит словарь уровней (подсказка).
export default function LadderRows({ view, edit = null, voice = null, disabled = false }) {
  if (!view.length) return <p className="aeHint">Список пуст — добавь слова ниже.</p>
  return (
    <ol className="ldRows">
      {view.map((r, i) => (
        <li key={r.word} className={r.why ? 'ldRow ldRowBad' : 'ldRow'} data-testid="ladder-row" data-word={r.word}>
          <div className="ldRowTop">
            <span className="ldNum">{i + 1}</span>
            <span className="ldWord">{r.word}</span>
            {r.own && <span className="ldOwn">своё</span>}
            <span className="ldTr">{r.translation || '—'}</span>
            {!edit && <span className="ldLevel">{r.level}</span>}
          </div>
          {r.moduleTitle && <div className="ldMod">из фразы «{r.moduleTitle}»</div>}
          {r.why && <div className="ldWhy">Не годится: {r.why}</div>}
          {edit && voice && r.own && <LadderVoice row={r} voice={voice} disabled={disabled} />}
          {edit && r.dict !== undefined && <div className="ldMod" data-testid="ladder-dict">{r.dict ? `по словарю: ${r.dict}${r.dict === r.level ? '' : ` · выбрано ${r.level}`}` : 'в словаре уровней нет — уровень на твой выбор'}</div>}
          {edit && (
            <div className="ldCtl">
              <div className="ldLevels" role="group" aria-label={`Уровень слова ${r.word}`}>
                {CEFR.map(l => (
                  <button key={l} type="button" className={l === r.level ? 'ldLvl ldLvlOn' : 'ldLvl'} aria-pressed={l === r.level} disabled={disabled} onClick={() => edit(rows => setRowLevel(rows, i, l))}>{l}</button>
                ))}
              </div>
              <div className="ldMoves">
                <button type="button" className="ldBtn" aria-label={`Поднять ${r.word} выше`} disabled={disabled || i === 0} onClick={() => edit(rows => moveRow(rows, i, -1))}>↑</button>
                <button type="button" className="ldBtn" aria-label={`Опустить ${r.word} ниже`} disabled={disabled || i === view.length - 1} onClick={() => edit(rows => moveRow(rows, i, 1))}>↓</button>
                <button type="button" className="ldBtn ldDel" aria-label={`Убрать ${r.word}`} disabled={disabled} onClick={() => edit(rows => removeRow(rows, i))}>✕</button>
              </div>
            </div>
          )}
        </li>
      ))}
    </ol>
  )
}
