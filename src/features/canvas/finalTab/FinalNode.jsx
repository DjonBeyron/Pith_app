import { memo } from 'react'
import { linesOf } from '../../dialog/engine/dialogLines.js'

const FLAG = { gold: 'целевая фраза', violet: 'перенос', yellow: 'возврат', green: '' }
const first = list => linesOf(list)[0] ?? { text: '', ru: '' }

// Нода холста финала — по образцу ноды холста урока: цветная полоска сверху, зелёный номер (#3 — ход, #3.2 — ответ). Текст не обрезается: высоту ноды считает finalGraph.js.
// Виды: start — «Старт» (задание Пита), ask — «Мия спрашивает» (вопрос, перевод, картинки и блок «Если ответ не по сценарию»), intent — «Ответ ученика», end — «Конец сцены».
// При сильном отдалении (far) содержимое не рисуется — остаётся крупный номер и короткая подпись, как у нод урока.
function FinalNode({ node, selected, far, onSelect }) {
  const style = { left: node.x, top: node.y, width: node.w, height: node.h }
  if (node.kind === 'end') return <div className="fcNode fcNode--end" style={style}><i className="fcBarTop" />Конец сцены</div>
  if (node.kind === 'start') {
    return (
      <div className="fcNode fcNode--start" style={style} role="button" tabIndex={0} onClick={() => onSelect({ scene: true })}>
        <i className="fcBarTop" />
        {far ? <div className="fcFar"><b>Старт</b></div> : <><div className="fcNodeTop"><b>Старт · задание от Пита</b></div><p className="fcRu">{node.brief || '— задания нет —'}</p></>}
      </div>
    )
  }
  const pick = () => onSelect({ turnId: node.turnId, intentId: node.kind === 'intent' ? node.intentId : null })
  const props = { style, role: 'button', tabIndex: 0, onClick: pick, onKeyDown: e => { if (e.key === 'Enter') pick() }, 'aria-pressed': selected }
  const on = selected ? ' is-on' : ''
  if (node.kind === 'ask') {
    const t = node.turn
    const ask = first(t.ask)
    return (
      <div className={`fcNode fcNode--ask${on}`} {...props} data-testid={`fc-ask-${t.id}`}>
        <i className="fcBarTop" />
        {far ? <div className="fcFar"><b>#{node.seq}</b><span>{t.label || t.id}</span></div> : (
          <>
            <div className="fcNodeTop"><span className="fcSeq">#{node.seq}</span><b>Мия спрашивает</b>{node.unvoiced > 0 && <span className="fcMute" title="Реплик без озвучки">🔇 {node.unvoiced}</span>}</div>
            <p className="fcEn">{ask.text || '— вопроса нет —'}</p>
            <p className="fcRu">{ask.ru}</p>
            {(t.visual?.items ?? []).length > 0 && <div className="fcPics"><i>на экране:</i>{t.visual.items.map(x => <span className="fcPic" key={x}>{x}</span>)}</div>}
            <div className="fcOff">
              <b>Если ответ не по сценарию</b>
              {node.events.map(e => <p key={e.name}><i>{e.name}</i> → {e.text}</p>)}
            </div>
          </>
        )}
      </div>
    )
  }
  const it = node.intent
  const react = first(it.react)
  return (
    <div className={`fcNode fcNode--int fcTone--${node.tone}${on}`} {...props} data-testid={`fc-int-${node.turnId}-${it.id}`}>
      <i className="fcBarTop" />
      {far ? <div className="fcFar"><b>#{node.seq}</b><span>{node.answer}</span></div> : (
        <>
          <div className="fcNodeTop"><span className="fcSeq">#{node.seq}</span><b>Ответ ученика{FLAG[node.tone] ? ` · ${FLAG[node.tone]}` : ''}</b>{node.unvoiced > 0 && <span className="fcMute" title="Реплик без озвучки">🔇 {node.unvoiced}</span>}</div>
          <p className="fcEn">{node.answer}</p>
          {(it.fillers ?? []).length > 0 && <p className="fcFill">** = {it.fillers.join(' / ')}</p>}
          <p className="fcRu fcReact"><i>Мия:</i> {react.text || '—'}</p>
          <p className="fcRu">{react.ru}</p>
          <div className="fcNodeFoot"><span className="fcTo">{node.toText}</span></div>
        </>
      )}
    </div>
  )
}

export default memo(FinalNode)
