import { useState } from 'react'
import { CEFR, levelLabel, LADDER_MAX } from './ladderForm.js'
import { addOwnRow, ownError, OWN_TRANSLATION_MAX } from './ladderOwn.js'
import { dictLevel } from './ladderLevels.js'

// «+ Своё слово»: слово, которого нет в модулях, — слово, перевод и уровень задаёт админ. Уровень подставляется из словаря
// (cefr), это подсказка: его можно поменять; слова в словаре нет — уровень выбирается вручную. Озвучивается слово уже в списке.
export default function LadderOwnAdd({ rows, edit, cefr, disabled = false }) {
  const [open, setOpen] = useState(false)
  const [word, setWord] = useState('')
  const [translation, setTranslation] = useState('')
  const [picked, setPicked] = useState(null) // уровень, выбранный вручную (null — берём подсказку словаря)
  const [tried, setTried] = useState(false)
  const full = rows.length >= LADDER_MAX
  if (!open) return <button type="button" className="ldAdd" disabled={disabled || full} onClick={() => setOpen(true)} data-testid="ladder-own-open">+ Своё слово</button>

  const dict = dictLevel(word, cefr), level = picked ?? dict
  const draft = { word, translation, level }
  const error = ownError(draft, rows)
  function add() {
    if (error) { setTried(true); return }
    edit(r => addOwnRow(r, draft))
    setWord(''); setTranslation(''); setPicked(null); setTried(false)
  }
  const hint = !word.trim() ? 'Уровень подставится из словаря, когда напишешь слово.'
    : dict ? `По словарю это ${dict}${picked && picked !== dict ? `, выбрано ${picked}` : ''} — можно поменять.`
      : cefr ? 'Уровень в словаре не найден — выбери сам.' : 'Словарь уровней не загрузился — выбери уровень сам.'
  return (
    <div className="ldPick" data-testid="ladder-own">
      <div className="ldOwnFields">
        <input className="ldSearch" value={word} onChange={e => setWord(e.target.value)} placeholder="Слово по-английски" aria-label="Своё слово" autoCapitalize="none" autoCorrect="off" spellCheck={false} maxLength={40} />
        <input className="ldSearch" value={translation} onChange={e => setTranslation(e.target.value)} placeholder="Перевод" aria-label="Перевод своего слова" maxLength={OWN_TRANSLATION_MAX} />
      </div>
      <div className="ldLevels" role="group" aria-label="Уровень своего слова">
        {CEFR.map(l => <button key={l} type="button" className={l === level ? 'ldLvl ldLvlOn' : 'ldLvl'} aria-pressed={l === level} onClick={() => setPicked(l)}>{levelLabel(l)}</button>)}
      </div>
      <p className="aeHint" data-testid="ladder-own-hint">{hint}</p>
      {tried && error && <p className="ldBlock" data-testid="ladder-own-error">{error}.</p>}
      <div className="ldBtns">
        <button type="button" className="primaryBtn" onClick={add} disabled={disabled} data-testid="ladder-own-add">Добавить в лесенку</button>
        <button type="button" className="aeRefresh" onClick={() => { setOpen(false); setTried(false) }}>Закрыть</button>
      </div>
    </div>
  )
}
