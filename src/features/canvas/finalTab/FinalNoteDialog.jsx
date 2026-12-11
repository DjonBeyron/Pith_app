import { useState } from 'react'
import { createPortal } from 'react-dom'
import NoteComment from '../review/NoteComment.jsx'
import { useDragWindow } from '../review/useDragWindow.js'

const Bubble = ({ who, text, ru }) => (
  <div className="rvwNtPreview"><div className="rvwPhone"><div className="lessonPlayer rvwLessonPlayer"><div className="playerFeed rvwPlayerFeed"><div className="playerFeedInner">
    <div className={`playerMsgRow${who === 'you' ? ' playerMsgRowRight' : ''}`}><div className={`playerMsgBubble playerMsgBubble--${who === 'you' ? 'response' : 'text'}`}><p className="playerText">{text}</p>{ru && <p className="playerText fnNoteRu">{ru}</p>}</div></div>
  </div></div></div></div></div>
)

// Ответ ученика целиком: все формы блока. «До» — пузыри (выбранная выделена), «После» — по полю на форму
function FormsSide({ label, hint, forms, quote, value, onChange }) {
  return (
    <div className="rvwNtSide">
      <div className="rvwNtLabel">{label}<span>{hint}</span></div>
      {value ? (
        <div className="rvwEd">{value.map((t, i) => <div key={i} className="rvwEdBlock"><label className="rvwEdLbl">{`Форма ${i + 1}`}</label><textarea className="rvwEdIn" rows={2} value={t} onChange={e => onChange(value.map((x, j) => (j === i ? e.target.value : x)))} /></div>)}</div>
      ) : forms.map((t, i) => <div key={i} className={`fnForm${t === quote ? ' is-sel' : ''}`}><Bubble who="you" text={t} /></div>)}
    </div>
  )
}

function Side({ label, hint, who, value, ro, onChange }) {
  const field = (name, key, rows) => (
    <div className="rvwEdBlock"><label className="rvwEdLbl">{name}</label><textarea className="rvwEdIn" rows={rows} readOnly={ro} value={value[key]} onChange={e => onChange?.({ ...value, [key]: e.target.value })} /></div>
  )
  return (
    <div className="rvwNtSide">
      <div className="rvwNtLabel">{label}<span>{hint}</span></div>
      <Bubble who={who} text={value.text} ru={value.ru} />
      <div className="rvwEd">{field(who === 'you' ? 'Ответ ученика' : 'Реплика Мии', 'text', 2)}{who !== 'you' && field('Перевод', 'ru', 2)}</div>
    </div>
  )
}

// Окно «Замечание» в «Разборе» финала — тот же вид, что у окна замечания «Разбора урока» (NoteDialog: стили rvwNt*, превью «как в плеере», та же нижняя часть NoteComment с шаблонами):
// слева «До» — реплика как была (не меняется), справа «После» — её можно править (реплика Мии и перевод), снизу шаблон и комментарий. В замечание уходят и «до», и «после».
// Правка реплики Мии сразу записывается в диалог (onSave получает after); правка ответа ученика — только в замечание (шаблон распознавания по ней не меняется).
// Без at.ref — общее замечание (только нижняя часть).
export default function FinalNoteDialog({ at, existing = [], onSave, onRemove, onClose }) {
  const general = !at?.ref
  const before = { text: at?.quote ?? '', ru: at?.ru ?? '' }
  const forms = at?.who === 'you' ? (at.forms?.length ? at.forms : [before.text]) : null
  const [after, setAfter] = useState(before)
  const [afterForms, setAfterForms] = useState(forms)
  const dirty = !general && (forms ? afterForms.some((t, i) => t.trim() !== forms[i]) : after.text.trim() !== before.text || after.ru.trim() !== before.ru)
  const { boxRef, style, onHeadMouseDown, onBoxMouseDown, reset } = useDragWindow(general ? 'pithy-review-win:general' : 'pithy-review-win:note')
  const cancel = () => { if (!dirty || window.confirm('Закрыть? Всё, что вы изменили в редакторе, будет отменено.')) onClose() }
  return createPortal(
    <div className="rvwNtBack" onMouseDown={e => e.stopPropagation()}>
      <div ref={boxRef} style={style} className={`rvwNtBox rvwNtSplit${general ? ' single' : ''}`} data-testid="final-note-dialog" onMouseDown={e => { e.stopPropagation(); onBoxMouseDown(e) }}>
        <div className="rvwNtHead" title="Тащи за шапку куда угодно; двойной клик — вернуть в центр" onMouseDown={onHeadMouseDown} onDoubleClick={reset}>
          <b>{general ? 'Общее замечание к финалу' : `Замечание · ход «${at.turn}» · ${at.who === 'you' ? 'ответ ученика' : 'Мия'}`}</b>
          <span className="rvwNtHeadBtns"><button type="button" className="rvwBtn" title={general ? 'Закрыть' : 'Закрыть: изменения в редакторе отменяются'} onClick={cancel}>Закрыть</button></span>
        </div>
        {!general && (
          <div className="rvwNtCols">
            {forms ? <>
              <FormsSide label="До" hint=" · все формы ответа, не меняются" forms={forms} quote={at.quote} />
              <FormsSide label="После" hint=" · можно править" forms={forms} value={afterForms} onChange={setAfterForms} />
            </> : <>
              <Side label="До" hint=" · оригинал, не меняется" who={at.who} value={before} ro />
              <Side label="После" hint=" · можно править" who={at.who} value={after} onChange={setAfter} />
            </>}
          </div>
        )}
        <NoteComment key={at?.ref ?? 'general'} existing={existing} dirty={dirty} onSave={(t, x) => onSave(t, x, dirty ? (forms ? afterForms.map(t => t.trim()) : { text: after.text.trim(), ru: after.ru.trim() }) : null)} onRemove={onRemove} onDone={onClose} />
      </div>
    </div>,
    document.body,
  )
}
