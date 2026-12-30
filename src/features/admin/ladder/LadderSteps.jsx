import { wordsText } from './ladderSteps.js'

// «Три шага» над списком слов: ① Слова → ② Озвучка → ③ Сохранить. У каждого шага — статус и, где нужно, одна главная кнопка.
// Шаг, который надо сделать сейчас, выделен; сделанные — приглушены, с галочкой. steps — ladderSteps.ladderSteps(...).
function Step({ n, title, status, state, testid, children }) {
  return (
    <li className={`ldStep ldStep_${state}`} data-testid={testid} data-state={state}>
      <div className="ldStepHead">
        <span className="ldStepNum" aria-hidden="true">{state === 'done' ? '✓' : n}</span>
        <span className="ldStepTitle">{title}</span>
        {status && <span className="ldStepStatus">{status}</span>}
      </div>
      {children}
    </li>
  )
}

export default function LadderSteps({ steps, dirty, saving, voiceBusy, onVoice, onSave }) {
  const { current, words, sound, save } = steps
  const state = (n, ok) => (current === n ? 'now' : ok ? 'done' : 'wait')
  const pct = sound.progress ? Math.round((100 * sound.progress.done) / Math.max(1, sound.progress.total)) : 0
  return (
    <ol className="ldSteps" data-testid="ladder-steps" data-current={current}>
      <Step n={1} title="Слова" status={<span data-testid="ladder-count">{words.status}</span>} state={state(1, words.ok)} testid="ladder-step-words">
        {words.hint && <p className="ldStepText" data-testid="ladder-words-hint">{words.hint}</p>}
        {words.notes.map(w => <p key={w} className="ldStepNote" data-testid="ladder-warning">{w}</p>)}
      </Step>

      <Step n={2} title="Озвучка" status={<span data-testid="ladder-voiced">{sound.status}</span>} state={state(2, sound.ok)} testid="ladder-step-voice">
        {!sound.ok && <p className="ldStepText">Каждому слову нужны две записи голосом Пита: само слово и его перевод. Одна кнопка озвучит всё, чего не хватает. Уже озвученное кредиты повторно не тратит.</p>}
        {sound.progress && (
          <div className="ldProg" role="status" data-testid="ladder-progress">
            <span>{sound.progress.text}</span>
            <span className="ldProgBar"><span style={{ width: `${pct}%` }} /></span>
          </div>
        )}
        {!sound.progress && sound.left > 0 && <button type="button" className="primaryBtn ldMain" onClick={onVoice} disabled={saving || voiceBusy} data-testid="ladder-voice-all">🔊 Озвучить всё (осталось {wordsText(sound.left)})</button>}
        {sound.ok && <p className="ldStepDone">✓ Все слова озвучены</p>}
        {sound.error && <p className="ldStepErr" data-testid="ladder-voice-error">{sound.error}</p>}
      </Step>

      <Step n={3} title="Сохранить" status={dirty ? 'есть несохранённые правки' : null} state={state(3, save.saved)} testid="ladder-step-save">
        {!save.saved && <button type="button" className="primaryBtn ldMain" onClick={onSave} disabled={saving || !save.can} data-testid="ladder-save">{saving ? 'Сохраняю…' : 'Сохранить'}</button>}
        {save.saved && <p className="ldStepDone" data-testid="ladder-saved">✓ {save.why}</p>}
        {!save.saved && save.why && <p className="ldStepText" data-testid="ladder-block">{save.why}</p>}
      </Step>
    </ol>
  )
}
