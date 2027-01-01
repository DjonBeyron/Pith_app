import { useState } from 'react'
import { rowVoice, needsVoiceOnly, voiceErr } from './ladderSteps.js'
import LadderRowEdit from './LadderRowEdit.jsx'
import { levelLabel } from './ladderForm.js'

// Слова первой игры по порядку — одной строкой каждое: номер, слово — перевод, уровень, ▶ (слово и перевод подряд; «без звука»,
// пока не озвучено) и ✎ «Изменить» (LadderRowEdit.jsx: уровень, место, убрать, отдельная озвучка; раскрыта одна строка).
// Красная строка — только негодное слово, с причиной. Слово, которому не хватает лишь озвучки, не красное: это шаг 2.
// view — ladderForm.viewRows; edit(fn) — правка; без edit — список только для чтения.
export default function LadderRows({ view, edit = null, voice = null, disabled = false, initialOpen = null }) {
  const [open, setOpen] = useState(initialOpen) // слово раскрытой строки
  if (!view.length) return <p className="ldActNote">Список пуст — добавь слова в «Ещё действия».</p>
  const lib = voice?.lib ?? null
  return (
    <ol className="ldRows">
      {view.map((r, i) => {
        const v = voice ? rowVoice(r, lib) : null
        const soft = voice ? needsVoiceOnly(r, lib) : false // не хватает только озвучки
        const bad = !!r.why && !soft, isOpen = open === r.word, err = voice?.errors[r.word]
        return (
          <li key={r.word} className={bad ? 'ldRow ldRowBad' : 'ldRow'} data-testid="ladder-row" data-word={r.word} data-voiced={v ? (v.both ? '1' : '0') : undefined}>
            <div className="ldRowTop">
              <span className="ldNum">{i + 1}</span>
              <span className="ldText"><span className="ldWord">{r.word}</span> <span className="ldTr">— {r.translation || 'нет перевода'}</span></span>
              <span className="ldLevel">{levelLabel(r.level)}</span>
              {edit && (v?.both
                ? <button type="button" className="ldIcon ldIconPlay" onClick={() => voice.play([v.word, v.ru])} aria-label={`Послушать ${r.word}`}>▶</button>
                : <span className="ldMute">без звука</span>)}
              {edit && <button type="button" className={isOpen ? 'ldIcon ldIconOn' : 'ldIcon'} aria-expanded={isOpen} onClick={() => setOpen(isOpen ? null : r.word)} aria-label={`Изменить ${r.word}`}>✎</button>}
            </div>
            {bad && <div className="ldWhy">Не годится: {r.why}{edit && !isOpen ? ' Нажми ✎.' : ''}</div>}
            {err && <div className="ldWhy">Не получилось озвучить: {voiceErr(err)}</div>}
            {edit && isOpen && <LadderRowEdit r={r} i={i} last={i === view.length - 1} edit={edit} voice={voice} disabled={disabled} />}
          </li>
        )
      })}
    </ol>
  )
}
