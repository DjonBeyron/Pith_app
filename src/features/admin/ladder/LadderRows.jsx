import { useState } from 'react'
import { rowVoice, needsVoiceOnly, voiceErr } from './ladderSteps.js'
import LadderRowEdit from './LadderRowEdit.jsx'

// Слова лесенки по порядку игры — компактной строкой: номер, слово — перевод, уровень, значок озвучки, ▶ (слово и перевод подряд).
// Всё остальное (уровень, место, убрать, отдельная озвучка) — под кнопкой «Изменить» (LadderRowEdit.jsx), раскрыта одна строка.
// Негодное слово — красная строка с причиной. Слову, которому не хватает только озвучки, красной строки нет: значок «нет звука»
// (это шаг 2, кнопка «Озвучить всё»). view — ladderForm.viewRows; edit(fn) — правка; без edit — список только для чтения.
export default function LadderRows({ view, edit = null, voice = null, disabled = false, initialOpen = null }) {
  const [open, setOpen] = useState(initialOpen) // слово раскрытой строки
  if (!view.length) return <p className="aeHint">Список пуст — добавь слова кнопками ниже.</p>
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
              <span className="ldLevel">{r.level}</span>
              {v && <span className={v.both ? 'ldSound ldSoundOk' : 'ldSound ldSoundNo'}>{v.both ? '🔊 ✓' : 'нет звука'}</span>}
            </div>
            {bad && <div className="ldWhy">Не годится: {r.why}{edit && !isOpen ? ' Нажми «Изменить».' : ''}</div>}
            {err && <div className="ldWhy">Не получилось озвучить: {voiceErr(err)}</div>}
            {edit && (
              <div className="ldRowBtns">
                <button type="button" className="ldBtn" disabled={!v?.word && !v?.ru} onClick={() => voice.play([v.word, v.ru])} aria-label={`Послушать ${r.word}`}>▶ послушать</button>
                <button type="button" className={isOpen ? 'ldBtn ldBtnOn' : 'ldBtn'} aria-expanded={isOpen} onClick={() => setOpen(isOpen ? null : r.word)} aria-label={`Изменить ${r.word}`}>{isOpen ? 'Свернуть' : 'Изменить'}</button>
              </div>
            )}
            {edit && isOpen && <LadderRowEdit r={r} i={i} last={i === view.length - 1} edit={edit} voice={voice} disabled={disabled} />}
          </li>
        )
      })}
    </ol>
  )
}
