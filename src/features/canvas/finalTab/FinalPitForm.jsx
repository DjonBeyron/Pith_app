import { TextField } from './FinalFields.jsx'
import { patchPit } from '../../dialog/canvas/finalChatEdit.js'
import { TEASE } from '../../dialog/engine/dialogHints.js'

const rows = s => String(s ?? '').split('\n')
const STEPS = [['1', 'Ступень 1: начало фразы'], ['2', 'Ступень 2: фраза с пропуском'], ['3', 'Ступень 3: образец целиком'], ['pick', 'Ход без фразы: Пит подбадривает']]

// Общие для всей сцены слова Пита в мини-чате перед подсказкой (dialog.pit.tease). Сама подсказка хода — в ноде «Пит в мини-чате» на холсте, приветствие — в ноде «Кнопка: в сцену».
/** Мини-чат Пита в сцене: приветствие и слова Пита перед подсказкой (сама подсказка — в ходе) */
export default function FinalPitForm({ dialog, onChange }) {
  const tease = dialog.pit?.tease ?? {}
  return (
    <div className="fcForm">
      <h4>Мини-чат Пита: слова перед подсказкой</h4>
      <p className="fcHint">Мини-чат открыт рядом со сценой всё время. Ученик зовёт Пита: тот отвечает здесь по-русски и даёт английскую подсказку хода (бирюзовые ноды под вопросом Мии). Все его ответы остаются в истории мини-чата до конца сцены.</p>
      {STEPS.map(([k, t]) => (
        <TextField key={k} area label={`${t} (вариант на строку, идут по кругу)`} value={(tease[k] ?? []).join('\n')} placeholder={TEASE[k].join('\n')} onChange={v => onChange(patchPit(dialog, { tease: { [k]: rows(v) } }))} />
      ))}
      <p className="fcHint">Тексты озвучиваются: без точек, тире и восклицательных знаков, только запятые и «?».</p>
    </div>
  )
}
