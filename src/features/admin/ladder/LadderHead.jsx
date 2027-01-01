import HelpButton from '../launch/help/HelpButton.jsx'

// Верх раздела «Первая игра новичка»: строка состояния с «?», одна главная кнопка следующего действия, прогресс озвучки и
// тонкая строка трёх шагов. head — ladderHead.ladderHead(...), steps — ladderSteps.ladderSteps(...) (null, пока своей лесенки нет).
const STEPS = [['words', 'Слова'], ['voice', 'Озвучка'], ['save', 'Сохранить']]
const NUM = ['①', '②', '③']
const TESTID = { voice: 'ladder-voice-all', save: 'ladder-save', preset: 'ladder-use-preset', fill: 'ladder-fill' }

export default function LadderHead({ head, steps, busy, onAction }) {
  const p = steps?.sound.progress
  const pct = p ? Math.round((100 * p.done) / Math.max(1, p.total)) : 0
  const done = steps ? [steps.words.ok, steps.sound.ok, steps.save.saved] : []
  return (
    <div className={`ldHead ldHead_${head.tone}`} data-testid="ladder-head" data-tone={head.tone}>
      <div className="ldHeadRow">
        <span className="ldHeadText" data-testid="ladder-now">{head.text}</span>
        {head.help !== 'game' && <HelpButton id={head.help} />}
      </div>
      {head.note && <p className="ldHeadNote" data-testid="ladder-note">{head.note}</p>}
      {p && (
        <div className="ldProg" role="status" data-testid="ladder-progress">
          <span>{p.text}</span>
          <span className="ldProgBar"><span style={{ width: `${pct}%` }} /></span>
        </div>
      )}
      {head.action && !p && (
        <button type="button" className={head.primary ? 'primaryBtn ldMain' : 'aeRefresh ldAlt'} onClick={() => onAction(head.action)} disabled={busy} data-testid={TESTID[head.action] ?? `ladder-do-${head.action}`}>{busy && head.action === 'save' ? 'Сохраняю…' : head.label}</button>
      )}
      {steps && (
        <ol className="ldLine" data-testid="ladder-steps" data-current={steps.current}>
          {STEPS.map(([id, title], i) => {
            const state = steps.current === i + 1 ? 'now' : done[i] ? 'done' : 'wait'
            return <li key={id} className={`ldLineStep ldLine_${state}`} data-testid={`ladder-step-${id}`} data-state={state}>{NUM[i]} {title}{state === 'done' ? ' ✓' : ''}</li>
          })}
        </ol>
      )}
    </div>
  )
}
