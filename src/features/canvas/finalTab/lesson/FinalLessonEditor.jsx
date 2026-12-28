import { useMemo, useState } from 'react'
import LessonStepCard from './LessonStepCard.jsx'
import LessonAddStep from './LessonAddStep.jsx'
import LessonSettingsCard from './LessonSettingsCard.jsx'
import FinalLessonJson from '../FinalLessonJson.jsx'
import { Line, Lines, Problems } from './LessonFields.jsx'
import { lessonDraft, setLessonField, addStep, stepFromLine, sceneAsks, sceneReplies, lessonProblems, applyLesson } from '../../../dialog/canvas/finalLessonEdit.js'
import '../../../../styles/dialog-review.css'
import '../../../../styles/canvas/final-lesson.css'

// Мини-редактор репетиции перед сценой (вкладка «Финал» → «Репетиция»; владелец 2026-12-28: «в стиле разбора») — лента сверху вниз, как репетиция идёт у ученика: вступление Пита,
// ключевая фраза, шаги карточками (LessonStepCard.jsx), прощание. Правится ЧЕРНОВИК (finalLessonEdit.js); линтер репетиции идёт на лету, его замечания стоят у своих карточек;
// «Записать в диалог» доступно только без ошибок. Диалог сменили снаружи (импорт, JSON ниже) — черновик берётся заново. JSON шагов — запасной путь, свёрнут внизу.
export default function FinalLessonEditor({ dialog, onChange }) {
  const src = JSON.stringify(dialog.lesson ?? null)
  const [st, setSt] = useState(() => ({ src, draft: lessonDraft(dialog) }))
  if (st.src !== src) setSt({ src, draft: lessonDraft(dialog) })
  const draft = st.src === src ? st.draft : lessonDraft(dialog)
  const edit = fn => setSt(s => ({ ...s, draft: fn(s.draft) }))
  const set = patch => edit(l => setLessonField(l, patch))
  const pr = useMemo(() => lessonProblems(dialog, draft), [dialog, draft])
  const asks = useMemo(() => sceneAsks(dialog), [dialog])
  const replyList = useMemo(() => ({ id: 'fle-replies', items: sceneReplies(dialog) }), [dialog])
  const dirty = JSON.stringify(draft) !== JSON.stringify(lessonDraft(dialog))
  const warns = pr.all.length - pr.errors
  const save = () => { const r = applyLesson(dialog, draft); if (r.dialog) onChange(r.dialog) }
  const add = at => <LessonAddStep asks={asks} onEmpty={() => edit(l => addStep(l, at))} onFromScene={a => edit(l => addStep(l, at, stepFromLine(dialog, a.turn, a.n)))} />
  return (
    <div className="fle" data-testid="final-lesson-editor">
      <div className="fleBar">
        <button type="button" className="fleSave" disabled={!dirty || pr.errors > 0} onClick={save} data-testid="lesson-save">Записать в диалог{dirty && pr.errors === 0 && <span className="fleDot" />}</button>
        {dirty && <button type="button" className="drvReset" onClick={() => setSt({ src, draft: lessonDraft(dialog) })}>Отменить правки</button>}
        <span className={`fleStatus${pr.errors ? ' drvBad' : warns ? ' drvWarn' : ''}`} role="status" data-testid="lesson-status">
          {!draft.steps.length ? (dialog.lesson == null ? 'Репетиции нет — добавьте первый шаг' : 'Шагов нет: запись уберёт репетицию из финала')
            : pr.errors ? `Ошибок: ${pr.errors}${warns ? `, замечаний: ${warns}` : ''} — в диалог не запишется` : warns ? `Замечаний: ${warns}` : 'Проверка чиста'}
          {dirty ? ' · есть незаписанные правки' : ''}
        </span>
      </div>
      <div className="drvFeed fleFeed">
        <p className="drvDivider">Репетиция с Питом перед сценой · шагов {draft.steps.length}</p>
        <div className="drvPitMsg fleMsg"><i>Пит открывает репетицию (intro, по реплике на строку)</i><Lines value={draft.intro} placeholder="пройдём весь разговор в кафе по шагам, я показываю, ты повторяешь" onChange={v => set({ intro: v })} /></div>
        <div className="fleCard fleKey">
          <Line label="Ключевая фраза модуля (key) — зелёная в пилюлях и в верхней строке; должна входить в целевую фразу" en value={draft.key} placeholder="I'm trying to" onChange={v => set({ key: v })} />
          <p className="fleHint">Целевая фраза модуля: «{dialog.target?.phrase ?? '—'}»</p>
        </div>
        <Problems list={pr.general} />
        <LessonSettingsCard lesson={draft} set={set} />
        {add(-1)}
        {draft.steps.map((s, i) => (
          <div key={i} className="fleStepWrap">
            <LessonStepCard step={s && typeof s === 'object' ? s : {}} i={i} total={draft.steps.length} asks={asks} replyList={replyList} problems={pr.steps[i]} edit={edit} />
            {add(i)}
          </div>
        ))}
        <div className="drvPitMsg fleMsg"><i>Пит прощается и ведёт в сцену (outro)</i><Line value={draft.outro} placeholder="всё, можно идти. пошли за пиццей" onChange={v => set({ outro: v })} /></div>
        <p className="drvEnd drvEnd--done">конец репетиции → сцена</p>
        <datalist id={replyList.id}>{replyList.items.map(o => <option key={o.text} value={o.text}>{o.ru}</option>)}</datalist>
        <details className="fleCard fleSettings">
          <summary>JSON шагов (запасной путь){dirty ? ' — сначала запишите или отмените правки выше' : ''}</summary>
          {!dirty && <FinalLessonJson dialog={dialog} onChange={onChange} />}
        </details>
      </div>
    </div>
  )
}
