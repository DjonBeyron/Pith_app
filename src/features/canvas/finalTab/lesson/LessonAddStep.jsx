// «Добавить шаг» в ленте редактора репетиции: пустой или из реплики сцены (подставит фразу Мии, перевод, образцовые ответы хода пилюлями и её ответ).
export default function LessonAddStep({ asks, onEmpty, onFromScene }) {
  return (
    <div className="fleAddStep">
      <button type="button" className="drvReset" onClick={onEmpty}>+ пустой шаг</button>
      <select className="fleAddSel" value="" onChange={e => { const a = asks[e.target.value]; if (a) onFromScene(a) }} aria-label="Добавить шаг из реплики сцены">
        <option value="">+ шаг из реплики сцены…</option>
        {asks.map((a, i) => <option key={i} value={i}>{a.label || a.turn}: {a.text}</option>)}
      </select>
    </div>
  )
}
