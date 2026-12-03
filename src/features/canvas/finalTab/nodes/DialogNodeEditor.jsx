import NodeTypeSelect from '../../NodeTypeSelect.jsx'
import DlgTriggers from './DlgTriggers.jsx'
import { Txt, Lines, Check } from './DlgFields.jsx'
import { out } from '../../../dialog/canvas/finalNodeModel.js'
import { OUTRO_TEXT } from '../../../dialog/ui/dialogChatText.js'
import '../../../../styles/canvas/dialog-nodes.css'

const ROLES = [['', '—'], ['warmup', 'разогрев'], ['choice', 'выбор'], ['target', 'целевая фраза'], ['transfer', 'перенос'], ['close', 'прощание']]
const FLAGS = [['target', 'Это целевая фраза'], ['transfer', 'Это перенос (рамка фразы, новое содержание)'], ['retry', 'Возврат: Мия отвечает, ход не двигается']]

// Содержимое нод сцены финала внутри обычной ноды холста (CanvasNode → NodeContentEditor → сюда): выбор типа, поля по типу ноды и выходы (DlgTriggers.jsx).
// Всё, что здесь правится, — данные ноды (typeData, triggers); в диалог их собирает finalNodesCompile.js.
export default function DialogNodeEditor({ node, onUpdate, updateTypeData, changeType, allNodes, onTriggerMeasure }) {
  const d = node.typeData?.[node.type] ?? {}
  const set = updateTypeData
  const trig = props => <DlgTriggers node={node} allNodes={allNodes} onUpdate={onUpdate} onMeasure={onTriggerMeasure} {...props} />
  // Флаги ответа меняют набор выходов: возврат — без «дальше», цель и перенос — с выходами «почти верно»
  const flag = (k, on) => onUpdate(cur => {
    const data = { ...(cur.typeData?.dlg_say ?? {}), [k]: on }
    let t = cur.triggers ?? []
    if (data.retry) t = t.filter(x => x.if !== 'dlg_next'); else if (!t.some(x => x.if === 'dlg_next')) t = [out('dlg_next'), ...t]
    const goal = data.target || data.transfer
    if (!goal) t = t.filter(x => x.if !== 'dlg_near1' && x.if !== 'dlg_near2'); else if (!t.some(x => x.if === 'dlg_near1')) t = [...t, out('dlg_near1'), out('dlg_near2')]
    return { typeData: { ...cur.typeData, dlg_say: data }, triggers: t }
  })
  return (
    <div className="nodeContentEditor dlgEditor">
      <NodeTypeSelect value={node.type} onChange={changeType} />
      {node.type === 'dlg_go' && (<>
        <p className="dlgHint">Кнопка под последним сообщением Пита. По нажатию чат сворачивается и открывается сцена; после сцены ученик возвращается в этот же чат.</p>
        <Txt label="Подпись кнопки" value={d.label} placeholder={d.labelAuto} onChange={v => set({ label: v })} />
        <Txt label="Первое сообщение Пита в мини-чате сцены" value={d.hello} placeholder={d.helloAuto} onChange={v => set({ hello: v })} />
        {trig()}
      </>)}
      {node.type === 'dlg_ask' && (<>
        <Txt label="Имя хода (латиницей)" value={d.id} placeholder="order" onChange={v => set({ id: v.replace(/[^a-z0-9_-]/gi, '') })} />
        <Txt label="Как Пит называет ход в разборе" value={d.label} placeholder="про размер" onChange={v => set({ label: v })} />
        <label className="dlgField"><span className="dlgLbl">Роль хода</span>
          <select className="nodeTriggerSel" value={d.role ?? ''} onClick={e => e.stopPropagation()} onChange={e => set({ role: e.target.value })}>{ROLES.map(([v, t]) => <option key={v} value={v}>{t}</option>)}</select>
        </label>
        <Lines label="Мия спрашивает" lines={d.ask} onChange={v => set({ ask: v })} />
        <Txt label="Картинка хода: вид" value={d.visualKind} placeholder="menu, sizes, halves, cups, cake, bill" onChange={v => set({ visualKind: v })} />
        <Txt label="На картинке (через запятую)" value={d.visualItems} onChange={v => set({ visualItems: v })} />
        {trig({ addKind: 'dlg_answer', addLabel: '+ Ответ ученика' })}
      </>)}
      {node.type === 'dlg_say' && (<>
        <Txt label="Имя ответа (латиницей)" value={d.id} placeholder="pizza" onChange={v => set({ id: v.replace(/[^a-z0-9_-]/gi, '') })} />
        <Txt area rows={3} label="Что принимаем (шаблон на строку)" value={d.say} placeholder="(a)? pizza (please)?" onChange={v => set({ say: v })} />
        <p className="dlgHint">(слово)? — необязательное, a|b — любое из двух, ** — слово из списка ниже.</p>
        <Txt label="Образцовый ответ (его подсказывает Пит)" value={d.ideal} onChange={v => set({ ideal: v })} />
        <Txt label="Слова вместо ** (через запятую)" value={d.fillers} onChange={v => set({ fillers: v })} />
        {FLAGS.map(([k, t]) => <Check key={k} label={t} checked={d[k]} onChange={on => flag(k, on)} />)}
        <Lines label="Мия отвечает" lines={d.react} onChange={v => set({ react: v })} />
        <Lines label="Мия повторяет верно" hint="Ученик пропустил мелочь (артикль): Мия повторяет правильно, не поправляя" lines={d.recast} onChange={v => set({ recast: v })} />
        {trig()}
      </>)}
      {node.type === 'dlg_mia' && (<>
        {d.what && <p className="dlgHint">Когда: {d.what}</p>}
        {d.auto && <p className="dlgAuto">Стандартная реплика. Измените текст, и она станет своей для этого хода.</p>}
        <Lines label="Мия говорит" lines={d.lines} onChange={v => set({ lines: v, auto: false })} />
        {trig()}
      </>)}
      {node.type === 'dlg_pit' && (d.noTarget ? (<>
        <p className="dlgHint">У хода нет «правильной фразы»: Пит в мини-чате подбадривает, а Мия называет варианты.</p>
        <Lines label="Мия называет варианты" lines={d.choices} onChange={v => set({ choices: v })} />
      </>) : (<>
        <p className="dlgHint">Мини-чат открыт рядом со сценой. Каждая просьба о помощи даёт следующую ступень; ответы Пита остаются в истории мини-чата. Пусто — Пит соберёт сам из образцового ответа.</p>
        {[0, 1, 2].map(i => <Txt key={i} label={['Ступень 1: начало фразы', 'Ступень 2: фраза с пропуском', 'Ступень 3: образец целиком'][i]} value={d.hints?.[i]} placeholder={d.hintsAuto?.[i]} onChange={v => set({ hints: [0, 1, 2].map(k => (k === i ? v : d.hints?.[k] ?? '')) })} />)}
      </>))}
      {node.type === 'dlg_outro' && (<>
        <p className="dlgHint">{d.title || 'Сообщение Пита в чате после сцены'}{d.voice ? ' · голосовое' : ''}. Пусто — стандартный текст.</p>
        {(d.variants ?? []).map(v => (v.key
          ? <Txt key={v.key} area label={`Если: ${v.when}`} value={d.texts?.[v.key]} placeholder={OUTRO_TEXT[v.key]} onChange={t => set({ texts: { ...(d.texts ?? {}), [v.key]: t } })} />
          : <p key="auto" className="dlgAuto">{v.auto}</p>))}
        {trig()}
      </>)}
    </div>
  )
}
