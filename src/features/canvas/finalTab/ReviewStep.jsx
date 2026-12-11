import { linesOf } from '../../dialog/engine/dialogLines.js'

const pen = (title, onClick) => <button type="button" className="drvPen" title={title} aria-label={title} onClick={e => { e.stopPropagation(); onClick() }}>✎</button>

/** Реплики Мии подряд (слева, с переводом). id — какую ноду холста открывает клик; вопрос хода (kind ask) ещё и правится пером */
export function MiaLines({ lines, num, askId, reactId, on, onShow, onEdit, onNote = null, noted = null }) {
  return lines.map((l, i) => {
    const isAsk = l.kind === 'ask' || !reactId
    const id = isAsk ? askId : reactId
    return (
      <div key={i} className={`drvMsg drvMsg--mia${isAsk ? '' : ' drvMsg--re'}${on(id)}`} onClick={e => { e.stopPropagation(); onShow(id) }}>
        {isAsk && onEdit && pen('Править в отдельном окне', () => onEdit(id))}
        {onNote && id && <button type="button" className={`drvNote${noted?.(id, l.text) ? ' has-note' : ''}`} title="Замечание к этой реплике" aria-label="Замечание" onClick={e => { e.stopPropagation(); onNote({ ref: id, who: 'mia', kind: l.kind, quote: l.text, ru: linesOf(l)[0]?.ru ?? l.ru ?? '' }) }}>💬</button>}
        {isAsk && num != null && i === 0 && <em>#{num}</em>}
        <span>{l.text}</span><small>{linesOf(l)[0]?.ru ?? l.ru ?? ''}</small>
      </div>
    )
  })
}

/** Ряд чипов-вариантов ответа ученика на шаге: выбранный подсвечен, цвет по тону интента */
export function Options({ step, onPick, on, say, onEdit, onNote = null, noted = null }) {
  return (
    <div className="drvOpts">
      {step.options.map(o => {
        const chosen = o.key === step.chosen
        return (
          <button key={o.key} type="button" className={`drvOpt drvTone--${o.tone}${chosen ? ' is-chosen' : ''}${chosen && o.intentId && on(say(o)) ? ' is-on' : ''}`} onClick={() => onPick(o)}>
            {chosen && o.intentId && onEdit && <span className="drvOptPen" role="button" tabIndex={0} title="Править в отдельном окне" onClick={e => { e.stopPropagation(); onEdit(say(o)) }} onKeyDown={e => { if (e.key === 'Enter') { e.stopPropagation(); onEdit(say(o)) } }}>✎</span>}
            {o.text}
            {chosen && o.intentId && onNote && <span className={`drvOptPen drvOptNote${noted?.(say(o), o.text) ? ' has-note' : ''}`} role="button" tabIndex={0} title="Замечание к этому ответу" onClick={e => { e.stopPropagation(); onNote({ ref: say(o), who: 'you', quote: o.text }) }} onKeyDown={e => { if (e.key === 'Enter') { e.stopPropagation(); onNote({ ref: say(o), who: 'you', quote: o.text }) } }}>💬</span>}
          </button>
        )
      })}
    </div>
  )
}
