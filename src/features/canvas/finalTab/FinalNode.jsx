import { memo } from 'react'

const CLS = { top: 'fcNodeTop', en: 'fcEn', ru: 'fcRu', small: 'fcSmall', foot: 'fcFoot' }

// Нода холста финала — по образцу ноды холста урока: цветная полоска сверху, первая строка — номер и что это за нода, дальше текст целиком (высоту считает finalGraph.js).
// Что в ноде — решает раскладка (node.rows), здесь только отрисовка. Цвет — по смыслу: чат Пита, вопрос Мии, ответ ученика (обычный / цель / перенос / возврат),
// событие от Мии (красный), мини-чат Пита (бирюзовый). При сильном отдалении (far) остаются крупный номер и короткая подпись, как у нод урока.
function FinalNode({ node, selected, far, onSelect }) {
  const style = { left: node.x, top: node.y, width: node.w, height: node.h }
  const pick = () => node.sel && onSelect({ key: node.key, ...node.sel })
  return (
    <div className={`fcNode fcNode--${node.kind} fcTone--${node.tone}${selected ? ' is-on' : ''}${node.sel ? '' : ' is-fixed'}`} style={style} role={node.sel ? 'button' : undefined} tabIndex={node.sel ? 0 : undefined}
      onClick={pick} onKeyDown={e => { if (e.key === 'Enter') pick() }} aria-pressed={node.sel ? selected : undefined} data-testid={`fc-${node.key}`}>
      <i className="fcBarTop" />
      {far ? <div className="fcFar"><b>{node.seq}</b><span>{node.far}</span></div> : (
        <>
          {node.rows.map((r, i) => (r.t === 'top'
            ? <div className="fcNodeTop" key={i}><b>{r.text}</b>{node.unvoiced > 0 && <span className="fcMute" title="Реплик без озвучки">🔇 {node.unvoiced}</span>}</div>
            : <p className={CLS[r.t]} key={i}>{r.text}</p>))}
        </>
      )}
    </div>
  )
}

export default memo(FinalNode)
