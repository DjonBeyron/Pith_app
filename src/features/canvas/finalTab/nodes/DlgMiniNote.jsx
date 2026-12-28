import { useContext } from 'react'
import { FinalNpcContext } from '../FinalNpcContext.js'
import { nodeSummary } from '../../../dialog/canvas/finalNodeModel.js'

// Подпись свёрнутой ноды сцены финала: кто говорит и что, и что будет потом. У нод урока в свёрнутом виде виден только тип — у нод сцены так не понять, что случится
// («Мия: если ответа нет…» выглядела тупиком), поэтому текст виден без раскрытия. Правка — в развёрнутой ноде (кнопка «›»).
export default function DlgMiniNote({ node }) {
  const rows = nodeSummary(node, useContext(FinalNpcContext))
  if (!rows.length) return null
  return (
    <div className="dlgMiniNote">
      {rows.map((r, i) => <p key={i}><i>{r.who}{r.text ? ':' : ''}</i>{r.text && <b> {r.text}</b>}</p>)}
    </div>
  )
}
