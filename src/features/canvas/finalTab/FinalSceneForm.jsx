import { TextField, CommitField } from './FinalFields.jsx'
import FinalLessonJson from './FinalLessonJson.jsx'
import { patchMeta } from '../../dialog/canvas/finalEdit.js'
import { patchId, patchTarget, patchBriefStep, addBriefStep, removeBriefStep, setWish, listOf, listText, answerIds } from '../../dialog/canvas/finalMetaEdit.js'
import { MIKAFE_ID } from '../../dialog/engine/mikafeBrief.js'

// Боковая панель «Сцена» холста финала: всё, чего нет в нодах, — id и название финала, целевая фраза (перевод, части, слова модуля), задание Пита, шаги его просьбы
// (текст шага и ответы сцены, которые его закрывают), ответы, исполняющие просьбу (wish), и репетиция (JSON-ом — FinalLessonJson.jsx). Правка уходит наверх новым диалогом (onChange).
// Шаги, просьба и репетиция — у первого визита; у второго — только его задание.
export default function FinalSceneForm({ dialog, visit, brief, onChange }) {
  const steps = dialog.scene?.brief?.steps ?? []
  const answers = answerIds(dialog)
  return (
    <div className="fcForm" data-testid="final-scene-form">
      <h4>Сцена</h4>
      <CommitField label="id финала (латиница, цифры, дефис)" value={dialog.id} placeholder="cafe-pizza" testId="final-id" onCommit={v => onChange(patchId(dialog, v))}
        hint="По id хранятся озвучка и замечания: сменили id — озвучку нужно записать заново. У нового финала id свой, не «mikafe-pizza»." />
      <TextField label="Название" value={dialog.title} onChange={v => onChange(patchMeta(dialog, visit, { title: v }))} />
      <TextField label="Целевая фраза" value={dialog.target?.phrase} onChange={v => onChange(patchMeta(dialog, visit, { phrase: v }))} />
      <TextField label="Перевод фразы" value={dialog.target?.ru} onChange={v => onChange(patchMeta(dialog, visit, { ru: v }))} />
      <CommitField label="Части фразы (через запятую)" value={listText(dialog.target?.parts)} placeholder="I'm trying to, both" onCommit={v => onChange(patchTarget(dialog, { parts: listOf(v) }))}
        hint="Режим частей: в сцене звучат слова и конструкции фразы по отдельности. Пусто — нужна фраза целиком." />
      <CommitField label="Слова модуля (через запятую)" value={listText(dialog.target?.words)} placeholder="pizza, large, both" onCommit={v => onChange(patchTarget(dialog, { words: listOf(v) }))} />
      <TextField area label={visit === 2 ? 'Задание второго визита (Пит говорит перед сценой)' : 'Задание (Пит говорит перед сценой)'} value={brief} onChange={v => onChange(patchMeta(dialog, visit, { brief: v }))} />
      {visit !== 2 && (<>
        <div className="fcLines" data-testid="final-brief-steps">
          <div className="fcLinesTop"><span>Просьба Пита по шагам</span><button type="button" onClick={() => onChange(addBriefStep(dialog))} aria-label="Добавить шаг просьбы">+</button></div>
          <p className="fcHint">Шаг — короткое действие («Взять большую порцию») и id ответов сцены, которые его закрывают. Все шаги закрыты и ничего лишнего не куплено — вторая звезда.</p>
          {dialog.id === MIKAFE_ID && steps.length > 0 && <p className="fcHint fcErr">У финала с id «{MIKAFE_ID}» сцена берёт список задач из кода приложения — правка шагов здесь на игру не влияет. Дайте финалу свой id.</p>}
          {steps.map((s, i) => (
            <div className="fcStep" key={i}>
              <div className="fcStepTop"><b>{i + 1}.</b><button type="button" onClick={() => onChange(removeBriefStep(dialog, i))} aria-label={`Убрать шаг ${i + 1}`}>×</button></div>
              <CommitField label="Что сделать" value={s.ru} onCommit={v => onChange(patchBriefStep(dialog, i, { ru: v }))} />
              <CommitField label="Закрывают ответы (id через запятую)" value={listText(s.got)} placeholder="large" onCommit={v => onChange(patchBriefStep(dialog, i, { got: listOf(v) }))} />
              <CommitField label="Срывают ответы (после них шаг не выполнить)" value={listText(s.fail)} placeholder="small" onCommit={v => onChange(patchBriefStep(dialog, i, { fail: listOf(v) }))} />
              <label className="fcChk"><input type="checkbox" checked={!!s.take} onChange={e => onChange(patchBriefStep(dialog, i, { take: e.target.checked }))} /><span>закрывается, когда заказ забран</span></label>
              {(s.turn || s.reach) && <p className="fcHint">Ещё закрывается ходом: {s.turn ? `любой ответ хода «${s.turn}»` : `сцена дошла до хода «${s.reach}»`} (правится в JSON)</p>}
            </div>
          ))}
          <details className="fcHint"><summary>id ответов сцены ({answers.length})</summary>{answers.map(a => `${a.id}${a.label ? ` («${a.label}»)` : ''}`).join(', ')}</details>
        </div>
        <CommitField label="Просьба Пита исполнена, если принят один из ответов (id через запятую)" value={listText(dialog.wish?.intents)} placeholder="both, half-yes" onCommit={v => onChange(setWish(dialog, listOf(v)))}
          hint="От этого зависит текст Пита после сцены: рад или грустит, но хвалит. Пусто — просьбы нет." />
        <FinalLessonJson dialog={dialog} onChange={onChange} />
      </>)}
    </div>
  )
}
