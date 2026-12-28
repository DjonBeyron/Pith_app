import StepAsk from './StepAsk.jsx'
import StepPills from './StepPills.jsx'
import { Line, Lines, Flag, Problems } from './LessonFields.jsx'
import { setStepField, setStepLine, removeStep, moveStep, dupStep } from '../../../dialog/canvas/finalLessonEdit.js'
import { DEMO_STEPS } from '../../../dialog/lesson/lessonScript.js'

// Карточка шага репетиции — сверху вниз так, как шаг идёт у ученика: подводка Пита → фраза собеседника (и её смысл голосом) → пилюли → свой пример Пита и «теперь ты» →
// слова Пита после ответа → ответ собеседника. Замечания линтера к этому шагу — под шапкой. Правка — функциями finalLessonEdit.js над черновиком (edit).
export default function LessonStepCard({ step, i, total, asks, replyList, problems, edit }) {
  const set = patch => edit(l => setStepField(l, i, patch))
  const demo = !step.solo && i < DEMO_STEPS // свой пример Пит показывает только в первых шагах и не в шаге «без примера»
  return (
    <section className={`fleCard${problems?.some(p => p.level === 'error') ? ' has-err' : ''}`} data-testid={`lesson-step-${i}`}>
      <header className="fleCardTop">
        <em>Шаг {i + 1}</em>
        <input className="fleIn fleId" value={step.id ?? ''} placeholder="имя шага" spellCheck={false} onChange={e => set({ id: e.target.value.replace(/[^a-z0-9_-]/gi, '') })} aria-label="Имя шага (латиницей)" />
        <span className="fleActs">
          <button type="button" className="fleIco" disabled={i === 0} onClick={() => edit(l => moveStep(l, i, -1))} title="Выше" aria-label="Шаг выше">↑</button>
          <button type="button" className="fleIco" disabled={i === total - 1} onClick={() => edit(l => moveStep(l, i, 1))} title="Ниже" aria-label="Шаг ниже">↓</button>
          <button type="button" className="fleIco" onClick={() => edit(l => dupStep(l, i))} title="Дублировать" aria-label="Дублировать шаг">⧉</button>
          <button type="button" className="fleIco" onClick={() => { if (window.confirm(`Удалить шаг ${i + 1}?`)) edit(l => removeStep(l, i)) }} title="Удалить" aria-label="Удалить шаг">🗑</button>
        </span>
      </header>
      <Problems list={problems} />
      <div className="drvPitMsg fleMsg"><i>Пит перед шагом (подводка, по реплике на строку)</i><Lines value={step.bridge} placeholder="поздоровались, теперь к делу" onChange={v => set({ bridge: v })} /></div>
      <StepAsk kind="ask" line={step.ask} options={asks} onChange={patch => edit(l => setStepLine(l, i, 'ask', patch))} />
      <div className="drvPitMsg fleMsg"><i>Пит: смысл фразы голосом</i><Line value={step.mean} placeholder="это значит, что вам принести" onChange={v => set({ mean: v })} /></div>
      <StepPills step={step} i={i} edit={edit} demo={demo} />
      <div className="drvPitMsg fleMsg">
        {demo ? <><i>Пит перед своим примером</i><Line value={step.lead} placeholder="я скажу так" onChange={v => set({ lead: v })} /></>
          : <i>Своего примера Пита здесь нет: {step.solo ? 'шаг «без примера»' : `пример он показывает только в первых ${DEMO_STEPS} шагах`}{step.lead ? ` (реплика «${step.lead}» не прозвучит)` : ''}</i>}
        <i>Пит: «теперь ты» (по реплике на строку)</i><Lines value={step.turn} one placeholder="теперь ты" onChange={v => set({ turn: v })} />
        <i>Пит после ответа ученика</i><Lines value={step.after} placeholder="тебе повторят медленнее" onChange={v => set({ after: v })} />
      </div>
      <StepAsk kind="reply" line={step.reply} options={replyList.items} listId={replyList.id} onChange={patch => edit(l => setStepLine(l, i, 'reply', patch))} />
      <div className="fleFlags">
        <Flag label="Без примера Пита" hint="ученик сразу выбирает и говорит сам (solo)" checked={step.solo} onChange={solo => set({ solo })} />
        <Flag label="Фраза сверху остаётся" hint="следующий шаг начинается с неё же (keep)" checked={step.keep} onChange={keep => set({ keep })} />
        {step.quick && <Flag label="Второй проход (quick)" hint="устарело: репетиция идёт одной волной, плеер это поле не читает" checked={step.quick} onChange={quick => set({ quick })} />}
      </div>
    </section>
  )
}
