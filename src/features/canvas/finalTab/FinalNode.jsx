import { memo } from 'react'
import { linesOf, asList } from '../../dialog/engine/dialogLines.js'

const ROLE = { warmup: 'разогрев', choice: 'выбор', target: 'цель', transfer: 'перенос', close: 'прощание' }
const FLAG = { gold: 'цель', violet: 'перенос', yellow: 'возврат', green: '' }
const first = list => linesOf(list)[0] ?? { text: '', ru: '' }

// Нода холста финала. Виды: ask — «Мия спрашивает» (синяя), events — «События» (красная), intent — «Ждём от ученика» (цвет по смыслу ответа), end — «Конец сцены» (серая).
function FinalNode({ node, selected, onSelect }) {
  const style = { left: node.x, top: node.y, width: node.w, height: node.h }
  if (node.kind === 'end') return <div className="fcNode fcNode--end" style={style}>Конец сцены</div>
  const pick = () => onSelect({ turnId: node.turnId, intentId: node.kind === 'intent' ? node.intentId : null })
  const props = { style, role: 'button', tabIndex: 0, onClick: pick, onKeyDown: e => { if (e.key === 'Enter') pick() }, 'aria-pressed': selected }
  if (node.kind === 'events') {
    return (
      <div className={`fcNode fcNode--events${selected ? ' is-on' : ''}`} {...props}>
        <div className="fcNodeTop"><b>События</b><span>если ответ не по сценарию</span></div>
        {node.events.map(e => <p className="fcEv" key={e.name}><i>{e.name}.</i> {e.text}</p>)}
      </div>
    )
  }
  if (node.kind === 'ask') {
    const t = node.turn
    const ask = first(t.ask)
    return (
      <div className={`fcNode fcNode--ask${selected ? ' is-on' : ''}`} {...props} data-testid={`fc-ask-${t.id}`}>
        <div className="fcNodeTop">
          <b>Мия спрашивает</b><span>{t.id}{t.label ? ` · ${t.label}` : ''}</span>
          {node.start && <em className="fcChip">старт</em>}
          {ROLE[t.role] && <em className="fcChip">{ROLE[t.role]}</em>}
          {node.lost && <em className="fcChip fcChip--bad">сюда нет стрелок</em>}
        </div>
        <p className="fcEn">{ask.text || '— вопроса нет —'}</p>
        <p className="fcRu">{ask.ru}</p>
        <div className="fcNodeFoot">
          {(t.visual?.items ?? []).slice(0, 4).map(x => <span className="fcPic" key={x}>{x}</span>)}
          {node.unvoiced > 0 && <span className="fcMute" title="Реплик без озвучки">без звука: {node.unvoiced}</span>}
        </div>
      </div>
    )
  }
  const it = node.intent
  const react = first(it.react)
  const answer = it.ideal ?? asList(it.say)[0] ?? ''
  return (
    <div className={`fcNode fcNode--int fcTone--${node.tone}${selected ? ' is-on' : ''}`} {...props} data-testid={`fc-int-${node.turnId}-${it.id}`}>
      <div className="fcNodeTop"><b>Ждём от ученика</b><span>{it.id}</span>{FLAG[node.tone] && <em className="fcChip">{FLAG[node.tone]}</em>}</div>
      <p className="fcEn">«{answer}»{(it.fillers ?? []).length > 0 && <span className="fcFill"> ** = {it.fillers.join(' / ')}</span>}</p>
      <p className="fcRu"><i>Мия:</i> {react.text || '—'}</p>
      <div className="fcNodeFoot">
        <span className="fcTo">{it.retry ? '↩ ход не двигается, Мия ждёт другой ответ' : `→ ${node.to.map(x => (x === 'end' ? 'конец' : x)).join(', ')}`}</span>
        {node.unvoiced > 0 && <span className="fcMute">без звука: {node.unvoiced}</span>}
      </div>
    </div>
  )
}

export default memo(FinalNode)
