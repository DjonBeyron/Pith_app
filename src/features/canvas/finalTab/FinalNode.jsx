import { memo } from 'react'
import { linesOf, asList } from '../../dialog/engine/dialogLines.js'
import { plainAnswer } from '../../dialog/canvas/finalGraph.js'

const FLAG = { gold: 'цель', violet: 'перенос', yellow: 'возврат', green: '' }
const EV_SHORT = { 'Молчит или «sorry?»': 'молчит', 'Непонятно, 1-й раз': 'не понят', 'Почти верно': 'почти верно', '«Пит, помоги»': 'Пит, помоги' }
const first = list => linesOf(list)[0] ?? { text: '', ru: '' }

// Нода холста финала — по образцу ноды холста урока: цветная полоска сверху, зелёный номер (#3 — ход, #3.2 — ответ), подпись вида ноды.
// Виды: ask — «Мия спрашивает», events — «События» (узкая, подробности в правке хода), intent — «Ответ ученика» (цвет по смыслу), end — «Конец сцены».
function FinalNode({ node, selected, onSelect }) {
  const style = { left: node.x, top: node.y, width: node.w, height: node.h }
  if (node.kind === 'end') return <div className="fcNode fcNode--end" style={style}><i className="fcBarTop" />Конец сцены</div>
  const pick = () => onSelect({ turnId: node.turnId, intentId: node.kind === 'intent' ? node.intentId : null })
  const props = { style, role: 'button', tabIndex: 0, onClick: pick, onKeyDown: e => { if (e.key === 'Enter') pick() }, 'aria-pressed': selected }
  const on = selected ? ' is-on' : ''
  if (node.kind === 'events') {
    return (
      <div className={`fcNode fcNode--events${on}`} {...props}>
        <i className="fcBarTop" />
        <div className="fcNodeTop"><b>События</b>{node.events.map(e => EV_SHORT[e.name]).filter(Boolean).map(t => <em className="fcChip" key={t}>{t}</em>)}</div>
      </div>
    )
  }
  if (node.kind === 'ask') {
    const t = node.turn
    const ask = first(t.ask)
    return (
      <div className={`fcNode fcNode--ask${on}`} {...props} data-testid={`fc-ask-${t.id}`}>
        <i className="fcBarTop" />
        <div className="fcNodeTop">
          <span className="fcSeq">#{node.seq}</span><b>Мия спрашивает</b>
          {node.start && <em className="fcChip">старт</em>}
        </div>
        <p className="fcEn">{ask.text || '— вопроса нет —'}</p>
        <p className="fcRu">{ask.ru}</p>
        <div className="fcNodeFoot">
          {(t.visual?.items ?? []).slice(0, 3).map(x => <span className="fcPic" key={x}>{x}</span>)}
          {node.unvoiced > 0 && <span className="fcMute" title="Реплик без озвучки">🔇 {node.unvoiced}</span>}
        </div>
      </div>
    )
  }
  const it = node.intent
  const answer = it.ideal ?? (plainAnswer(asList(it.say)[0]) || asList(it.say)[0] || '')
  return (
    <div className={`fcNode fcNode--int fcTone--${node.tone}${on}`} {...props} data-testid={`fc-int-${node.turnId}-${it.id}`}>
      <i className="fcBarTop" />
      <div className="fcNodeTop"><span className="fcSeq">#{node.seq}</span><b>Ответ ученика</b>{FLAG[node.tone] && <em className="fcChip">{FLAG[node.tone]}</em>}</div>
      <p className="fcEn">{answer}</p>
      <p className="fcRu"><i>Мия:</i> {first(it.react).text || '—'}</p>
      <div className="fcNodeFoot">
        <span className="fcTo">{it.retry ? '↩ ждёт другой ответ' : `→ ${node.toText}`}</span>
        {node.unvoiced > 0 && <span className="fcMute" title="Реплик без озвучки">🔇 {node.unvoiced}</span>}
      </div>
    </div>
  )
}

export default memo(FinalNode)
