import { addPill, removePill, movePill, setPill, setPick, setAfterPick, addPair, removePair, setPair } from '../../../dialog/canvas/finalLessonEdit.js'

// Пилюли шага репетиции — ожидаемые ответы ученика (справа, как ответы в «Разборе»): английский и перевод, порядок, какую из них Пит показывает своим примером,
// что он говорит, если ученик выбрал именно эту. Ниже — пары «слово — перевод» шага (подсвечиваются одним цветом в фразе и пилюлях).
export default function StepPills({ step, i, edit, demo }) {
  const pills = Array.isArray(step.pills) ? step.pills : []
  const pairs = (Array.isArray(step.pairs) ? step.pairs : []).map(p => (Array.isArray(p) ? p : [p?.en ?? '', p?.ru ?? '']))
  const pick = Math.min(pills.length - 1, Math.max(0, Number(step.pick) || 0))
  return (
    <div className="flePills">
      <p className="fleLbl">Пилюли — ответы ученика{demo ? ' (отметка — пример Пита)' : ''}</p>
      {pills.map((p, k) => (
        <div key={k} className="drvMsg drvMsg--me drvTone--green fleMsg flePill">
          <div className="flePillRow">
            {demo && <input type="radio" name={`pick-${i}`} checked={k === pick} onChange={() => edit(l => setPick(l, i, k))} title="Эту пилюлю Пит показывает своим примером" aria-label={`Пример Пита: пилюля ${k + 1}`} />}
            <input className="fleIn" lang="en" value={p.en ?? ''} placeholder="A pizza, please" spellCheck={false} onChange={e => edit(l => setPill(l, i, k, { en: e.target.value }))} aria-label={`Пилюля ${k + 1}, английский`} />
            <button type="button" className="fleIco" disabled={k === 0} onClick={() => edit(l => movePill(l, i, k, -1))} aria-label="Пилюлю выше">↑</button>
            <button type="button" className="fleIco" disabled={k === pills.length - 1} onClick={() => edit(l => movePill(l, i, k, 1))} aria-label="Пилюлю ниже">↓</button>
            <button type="button" className="fleIco" onClick={() => edit(l => removePill(l, i, k))} aria-label="Убрать пилюлю">×</button>
          </div>
          <input className="fleIn fleIn--ru" value={p.ru ?? ''} placeholder="перевод" onChange={e => edit(l => setPill(l, i, k, { ru: e.target.value }))} aria-label={`Пилюля ${k + 1}, перевод`} />
          {p.en && <input className="fleIn fleIn--pit" value={step.afterPick?.[p.en] ?? ''} placeholder="Пит, если выбрана эта (пусто — ничего)" onChange={e => edit(l => setAfterPick(l, i, p.en, e.target.value))} aria-label={`Пит после пилюли ${k + 1}`} />}
        </div>
      ))}
      <button type="button" className="drvReset fleAdd" onClick={() => edit(l => addPill(l, i))}>+ пилюля</button>
      <details className="flePairs" open={pairs.length > 0}>
        <summary>Пары «слово — перевод» ({pairs.length}) — из них план выделяет одно слово на фразу</summary>
        {pairs.map((p, k) => (
          <div key={k} className="flePair">
            <input className="fleIn" lang="en" value={p[0] ?? ''} placeholder="pizza" spellCheck={false} onChange={e => edit(l => setPair(l, i, k, 0, e.target.value))} aria-label={`Пара ${k + 1}, слово`} />
            <input className="fleIn fleIn--ru" value={p[1] ?? ''} placeholder="пиццу" onChange={e => edit(l => setPair(l, i, k, 1, e.target.value))} aria-label={`Пара ${k + 1}, перевод`} />
            <button type="button" className="fleIco" onClick={() => edit(l => removePair(l, i, k))} aria-label="Убрать пару">×</button>
          </div>
        ))}
        <button type="button" className="drvReset fleAdd" onClick={() => edit(l => addPair(l, i))}>+ пара</button>
      </details>
    </div>
  )
}
