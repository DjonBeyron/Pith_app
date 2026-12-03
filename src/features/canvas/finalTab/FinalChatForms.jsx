import { TextField } from './FinalFields.jsx'
import { introList, patchChat, addChat, removeChat, moveChat, resetIntro, patchGo, patchPit, patchOutro } from '../../dialog/canvas/finalChatEdit.js'
import { chatBefore, chatAfter } from '../../dialog/canvas/finalParts.js'
import { TEASE } from '../../dialog/engine/dialogHints.js'
import { OUTRO_TEXT } from '../../dialog/ui/dialogChatText.js'

const KINDS = [['text', 'текст'], ['voice', 'голосовое'], ['circle', 'видео-кружок'], ['rules', 'схема правил сцены']]
const rows = s => String(s ?? '').split('\n')
const STEPS = [['1', 'Ступень 1: начало фразы'], ['2', 'Ступень 2: фраза с пропуском'], ['3', 'Ступень 3: образец целиком'], ['pick', 'Ход без фразы: Пит подбадривает']]
const VARS = '{сколько} {где} {услышано} {не хватило} {слово} {фраза}'

// Боковые редакторы нод чата на холсте финала — всё, что вокруг сцены: сообщение Пита до кафе, кнопка перехода, мини-чат Пита в сцене, заготовка разбора после кафе.
// Каждая правка сразу пишется в диалог (finalChatEdit.js) — те же поля читает чат ученика, так что холст показывает ровно то, что случится.

/** Сообщение Пита в чате до кафе: вид, текст, место в очереди */
export function ChatForm({ dialog, visit, index, onChange, onSelect }) {
  const list = introList(dialog, visit)
  const m = list[index]
  if (!m) return null
  const set = patch => onChange(patchChat(dialog, visit, index, patch))
  const go = (d, i) => { onChange(d); onSelect({ key: `chat:${i}`, chat: i }) }
  return (
    <div className="fcForm">
      <h4>Чат до кафе: сообщение {index + 1} из {list.length}</h4>
      {!chatBefore(dialog, visit).own && <p className="fcHint">Сейчас это стандартные сообщения. Первая правка сохранит свой список для {visit === 2 ? 'второго' : 'первого'} визита.</p>}
      <label className="fcField"><span>Вид сообщения</span>
        <select value={m.kind} onChange={e => set({ kind: e.target.value })}>{KINDS.map(([v, t]) => <option key={v} value={v}>{t}</option>)}</select>
      </label>
      {m.kind === 'circle' && <TextField area label="Что Пит говорит в кружке (фраза на строку)" value={(m.lines ?? []).join('\n')} onChange={v => set({ lines: rows(v) })} />}
      {(m.kind === 'text' || m.kind === 'voice') && <TextField area label={m.kind === 'voice' ? 'Что Пит говорит голосом' : 'Текст сообщения'} value={m.text} onChange={v => set({ text: v })} />}
      {m.kind === 'rules' && <p className="fcHint">Готовая картинка: как устроена сцена (микрофон, Пит, огоньки). Текста у неё нет.</p>}
      <div className="fcBtns">
        <button type="button" disabled={index === 0} onClick={() => go(moveChat(dialog, visit, index, -1), index - 1)}>↑ выше</button>
        <button type="button" disabled={index === list.length - 1} onClick={() => go(moveChat(dialog, visit, index, 1), index + 1)}>↓ ниже</button>
        <button type="button" onClick={() => go(addChat(dialog, visit, index), index + 1)}>+ сообщение после</button>
        <button type="button" className="fcDanger" disabled={list.length < 2} onClick={() => { onChange(removeChat(dialog, visit, index)); onSelect(null) }}>Удалить</button>
        <button type="button" onClick={() => { if (window.confirm('Вернуть стандартные сообщения до кафе?')) { onChange(resetIntro(dialog, visit)); onSelect(null) } }}>Вернуть стандартные</button>
      </div>
    </div>
  )
}

/** Кнопка в чате, которая сворачивает чат и открывает кафе */
export function GoForm({ dialog, visit, onChange }) {
  return (
    <div className="fcForm">
      <h4>Переход из чата в кафе</h4>
      <p className="fcHint">Кнопка появляется под последним сообщением Пита. По нажатию чат сворачивается и открывается сцена, Мия говорит первый вопрос. После сцены ученик возвращается в этот же чат: история в нём сохраняется.</p>
      <TextField label="Подпись кнопки" value={dialog.scene?.go} placeholder={chatBefore(dialog, visit).go} onChange={v => onChange(patchGo(dialog, v))} />
    </div>
  )
}

/** Мини-чат Пита в сцене: приветствие и слова Пита перед подсказкой (сама подсказка — в ходе) */
export function PitForm({ dialog, onChange }) {
  const tease = dialog.pit?.tease ?? {}
  return (
    <div className="fcForm">
      <h4>Мини-чат Пита в кафе</h4>
      <p className="fcHint">Мини-чат открыт рядом со сценой всё время. Ученик зовёт Пита: тот отвечает здесь по-русски и даёт английскую подсказку хода (бирюзовые ноды под вопросом Мии). Все его ответы остаются в истории мини-чата до конца сцены.</p>
      <TextField label="Приветствие в мини-чате" value={dialog.pit?.hello} placeholder={chatBefore(dialog, 1).hello} onChange={v => onChange(patchPit(dialog, { hello: v }))} />
      {STEPS.map(([k, t]) => (
        <TextField key={k} area label={`${t} (вариант на строку, идут по кругу)`} value={(tease[k] ?? []).join('\n')} placeholder={TEASE[k].join('\n')} onChange={v => onChange(patchPit(dialog, { tease: { [k]: rows(v) } }))} />
      ))}
      <p className="fcHint">Тексты озвучиваются: без точек, тире и восклицательных знаков, только запятые и «?».</p>
    </div>
  )
}

/** Заготовка сообщения Пита в разборе после кафе */
export function OutroForm({ dialog, outroKey, onChange }) {
  const step = chatAfter(dialog).find(s => s.variants.some(v => v.key === outroKey))
  const v = step?.variants.find(x => x.key === outroKey)
  if (!v) return null
  return (
    <div className="fcForm">
      <h4>Чат после кафе: {step.title.toLowerCase()}</h4>
      <p className="fcHint">Звучит, если: {v.when}.{step.voice ? ' Это голосовое сообщение.' : ''}</p>
      <TextField area label="Текст сообщения" value={dialog.outro?.[outroKey]} placeholder={OUTRO_TEXT[outroKey]} onChange={t => onChange(patchOutro(dialog, outroKey, t))} />
      <p className="fcHint">Пусто — стандартный текст. Слова в скобках Пит подставит сам по тому, как прошла сцена: {VARS}.</p>
    </div>
  )
}
