import { useEffect, useState } from 'react'
import { useLadderForm } from './useLadderForm.js'
import { ladderSteps } from './ladderSteps.js'
import { ladderHead } from './ladderHead.js'
import LadderHead from './LadderHead.jsx'
import LadderRows from './LadderRows.jsx'
import LadderMore from './LadderMore.jsx'
import HelpButton from '../launch/help/HelpButton.jsx'
import '../../../styles/admin-ladder.css'

// Админ → «Запуск» → раздел «Первая игра новичка»: на каких словах новый человек играет игру-знакомство «Встряхни память».
// На экране по умолчанию — состояние и одна главная кнопка (LadderHead.jsx); слова свёрнуты под «Слова», второстепенное — под
// «Ещё действия» (LadderMore.jsx); пояснения — под «?». Логика — ladderForm.js, состояние и сохранение — useLadderForm.js.
// onNow(now) — сообщить вкладке, собирается ли игра (условие «Первая игра новичка» в общем счёте). deps — подмена в тестах.
export default function AdminLadderCard({ deps, onNow }) {
  const f = useLadderForm(deps)
  const [wordsOpen, setWordsOpen] = useState(null) // null — как решит раздел (раскрыт, если есть негодное слово)
  const [moreOpen, setMoreOpen] = useState(false)
  const known = !f.loading && !f.error
  useEffect(() => { onNow?.(f.loading ? null : f.error ? { ok: false, why: 'offline' } : f.now) }, [onNow, f.loading, f.error, f.now])

  const title = (
    <div className="lnSecHead">
      <span className="lnSecTitle">Первая игра новичка</span>
      <HelpButton id="game" />
    </div>
  )
  if (!known) return <section className="ldCard" data-testid="ladder-card">{title}{f.loading ? <p className="ldActNote">Загружаю слова…</p> : <><p className="aeError">Не удалось загрузить: {f.error}</p><button className="aeRefresh ldAlt" onClick={f.reload}>Загрузить заново</button></>}</section>

  const steps = f.editing ? ladderSteps(f) : null
  const head = ladderHead(f, steps)
  const view = f.editing ? f.view : f.now.words.map(w => ({ ...w, why: null }))
  const hasBad = f.editing && f.view.some(r => r.why && !(r.own && /озвуч/.test(r.why)))
  const showWords = wordsOpen ?? hasBad
  const act = { preset: f.takePreset, fill: () => { f.fill(); setWordsOpen(true) }, save: f.saveRows, reload: f.reload, voice: () => f.voice.voice(f.rows), words: () => setWordsOpen(true), toggle: () => setWordsOpen(o => !(o ?? hasBad)), more: () => { setMoreOpen(true); setWordsOpen(true) } }
  const voiceBusy = f.voice.busy != null
  const showing = fn => (...a) => { setWordsOpen(true); return fn(...a) } // добавил слово в «Ещё действия» — список раскрывается, чтобы его было видно
  return (
    <section className="ldCard" data-testid="ladder-card">
      {title}
      <LadderHead head={head} steps={steps} busy={f.busy || voiceBusy} onAction={a => act[a]()} />
      {f.restored && <p className="ldTip" data-testid="ladder-restored">Это несохранённые правки с прошлого раза. «Загрузить заново» в «Ещё действия» вернёт сохранённое.</p>}
      {f.msg && (f.msg.kind !== 'ok' || !f.editing) && <p className={f.msg.kind === 'ok' ? 'ldOk' : 'aeError'} role="status" data-testid="ladder-msg">{f.msg.text}</p>}

      {(f.editing || view.length > 0) && (
        <div className="ldFoldRow">
          <button type="button" className="ldFold" aria-expanded={showWords} onClick={act.toggle} data-testid="ladder-words">
            <span data-testid="ladder-count">Слова: {steps ? steps.words.status : view.length}</span>
            {steps && <span data-testid="ladder-voiced"> · {steps.sound.status}</span>}
            {steps?.words.notes.length > 0 && <span className="ldFoldTip"> · {steps.words.notes.length === 1 ? 'есть совет' : `советов: ${steps.words.notes.length}`}</span>} {showWords ? '▴' : '▾'}
          </button>
          <HelpButton id="levels" />
        </div>
      )}
      {showWords && (
        <>
          {steps?.words.notes.map(w => <p key={w} className="ldTip" data-testid="ladder-warning">{w}</p>)}
          {f.editing ? <LadderRows view={view} edit={f.edit} voice={f.voice} disabled={f.busy || voiceBusy} /> : <LadderRows view={view} />}
        </>
      )}
      <LadderMore f={{ ...f, edit: showing(f.edit), startEmpty: showing(f.startEmpty) }} open={moreOpen} onToggle={() => setMoreOpen(o => !o)} />
    </section>
  )
}
