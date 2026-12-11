import { linesOf } from '../../dialog/engine/dialogLines.js'

/** Реплики Мии подряд (слева, с переводом). id — какую ноду холста открывает клик; вопрос хода (kind ask) ещё и правится пером */
// ✎ в углу реплики и у выбранного ответа открывает окно ЗАМЕЧАНИЯ («До / После» + комментарий) — как в «Разборе урока» (владелец 2026-12-11); сама нода правится на холсте (клик по реплике ставит холст на неё)
export function MiaLines({ lines, num, askId, reactId, on, onShow, onNote = null, noted = null, onPlay = null }) {
  return lines.map((l, i) => {
    const isAsk = l.kind === 'ask' || !reactId
    const id = isAsk ? askId : reactId
    return (
      <div key={i} className={`drvMsg drvMsg--mia${isAsk ? '' : ' drvMsg--re'}${on(id)}`} onClick={e => { e.stopPropagation(); onPlay?.(l.text); onShow(id) }}>
        {onNote && id && <button type="button" className={`drvPen${noted?.(id, l.text) ? ' has-note' : ''}`} title="Замечание или правка этой реплики" aria-label="Замечание" onClick={e => { e.stopPropagation(); onNote({ ref: id, who: 'mia', kind: l.kind, quote: l.text, ru: linesOf(l)[0]?.ru ?? l.ru ?? '' }) }}>✎</button>}
        {isAsk && num != null && i === 0 && <em>#{num}</em>}
        <span>{l.text}</span><small>{linesOf(l)[0]?.ru ?? l.ru ?? ''}</small>
      </div>
    )
  })
}

/** Ряд чипов-вариантов ответа ученика на шаге: выбранный подсвечен, цвет по тону интента. Формы одного интента (их больше одной) обведены общей рамкой — единый блок ответа, замечание ✎ относится ко всему блоку */
export function Options({ step, onPick, on, say, onNote = null, noted = null }) {
  const groups = []
  for (const o of step.options) {
    const last = groups[groups.length - 1]
    if (o.intentId && last && last[0].intentId === o.intentId) last.push(o); else groups.push([o])
  }
  const chip = (o, forms) => {
    const chosen = o.key === step.chosen
    const open = () => onNote({ ref: say(o), who: 'you', quote: o.text, forms })
    return (
      <button key={o.key} type="button" className={`drvOpt drvTone--${o.tone}${chosen ? ' is-chosen' : ''}${chosen && o.intentId && on(say(o)) ? ' is-on' : ''}`} onClick={() => onPick(o)}>
        {chosen && o.intentId && onNote && <span className={`drvOptPen${noted?.(say(o), o.text) ? ' has-note' : ''}`} role="button" tabIndex={0} title="Замечание или правка этого ответа (всех его форм)" onClick={e => { e.stopPropagation(); open() }} onKeyDown={e => { if (e.key === 'Enter') { e.stopPropagation(); open() } }}>✎</span>}
        {o.text}
      </button>
    )
  }
  return (
    <div className="drvOpts">
      {groups.map(g => {
        const forms = g.map(o => o.text)
        const chips = g.map(o => chip(o, forms))
        return g.length > 1 ? <div key={g[0].key} className="drvGrp">{chips}</div> : chips
      })}
    </div>
  )
}
