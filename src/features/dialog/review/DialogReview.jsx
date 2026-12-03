import { memo, useMemo, useState } from 'react'
import { buildReview, FIELD_NAMES } from './reviewModel.js'
import { orderTurns, visitPart, toneOf, turnEvents } from '../canvas/finalGraph.js'
import '../../../styles/dialog-review.css'

// «Разбор» финала-диалога (админ) — по образцу «Разбора урока»: тёмный, три колонки. Слева лента сцены, как её увидит ученик (реплики Мии слева, ожидаемые ответы справа,
// номера те же, что на холсте: #3 — ход, #3.2 — ответ); в середине — выбранный ход целиком (все реплики с переводом и значком озвучки, шаблоны ответов, события, подсказки Пита);
// справа — чего не хватает (перевод, озвучка, картинки, замечания проверки) и стандартные реплики. dialog — JSON pit-dialog; voice — карта озвучки.
const Line = ({ r }) => (
  <li className="drvLine" data-voiced={r.voiced ? '1' : '0'}>
    <span className="drvVoice" title={r.voiced ? 'озвучено' : 'не озвучено'}>{r.voiced ? '🔊' : '🔇'}</span>
    <span className="drvText">{r.text}{r.ru ? <small>{r.ru}</small> : r.who === 'mia' ? <small className="drvBad">нет перевода</small> : null}</span>
  </li>
)
const Group = ({ title, list }) => (list?.length ? <div className="drvGroup"><h5>{title}</h5><ul>{list.map((r, i) => <Line key={`${i}-${r.text}`} r={r} />)}</ul></div> : null)
const ROLE = { warmup: 'разогрев', choice: 'выбор', target: 'целевая фраза', transfer: 'перенос', close: 'прощание' }
const TONE = { gold: 'цель', violet: 'перенос', yellow: 'возврат', green: '' }

function Feed({ turns, sel, onSel }) {
  return (
    <div className="drvFeed" data-testid="dialog-review">
      {turns.map((t, i) => (
        <div key={t.key}>
          {t.visit === 2 && turns[i - 1]?.visit !== 2 && <p className="drvDivider" data-testid="dr-revisit">Второй визит (через два дня)</p>}
          <section className={`drvSlot${sel === t.key ? ' is-on' : ''}`} onClick={() => onSel(t.key)} data-testid={`review-turn-${t.id}`}>
            <header><b>#{t.num}</b> {t.label || t.id}{t.role && <span className="drvChip">{ROLE[t.role] ?? t.role}</span>}</header>
            {(t.mia.ask ?? []).slice(0, 1).map(r => <div className="drvMsg drvMsg--mia" key={r.text}><span>{r.text}</span><small>{r.ru}</small></div>)}
            {t.intents.map((it, k) => (
              <div className="drvAnswer" key={it.id}>
                <div className={`drvMsg drvMsg--me drvTone--${it.tone}`}><span>{it.ideal ?? it.shown[0] ?? it.id}</span><small>#{t.num}.{k + 1}{TONE[it.tone] ? ` · ${TONE[it.tone]}` : ''} · {it.tone === 'yellow' ? 'ход не двигается' : `→ ${it.nextText}`}</small></div>
                {it.react.slice(0, 1).map(r => <div className="drvMsg drvMsg--mia drvMsg--re" key={r.text}><span>{r.text}</span><small>{r.ru}</small></div>)}
              </div>
            ))}
          </section>
        </div>
      ))}
    </div>
  )
}

function TurnCard({ t }) {
  if (!t) return <p className="drvEmpty">Выберите ход в ленте слева.</p>
  return (
    <div className="drvCard">
      <h4><b>#{t.num}</b> Ход «{t.id}»{t.label ? ` · ${t.label}` : ''}</h4>
      <p className="drvMeta">{t.visual ? `Картинки: ${t.visual.items?.join(' · ')}` : <span className="drvBad">Картинки хода нет</span>} · дальше по умолчанию: {t.next}</p>
      {Object.entries(t.mia).map(([f, list]) => <Group key={f} title={`Мия · ${FIELD_NAMES[f] ?? (f === 'pick' ? 'выбирает сама' : f)}`} list={list} />)}
      {t.intents.map((it, k) => (
        <div key={it.id} className={`drvIntent drvTone--${it.tone}`}>
          <h5>#{t.num}.{k + 1} Ответ «{it.id}» {it.flags.map(f => <span key={f} className="drvChip">{f}</span>)} <span className="drvNext">{it.tone === 'yellow' ? '↩ ход не двигается' : `→ ${it.nextText}`}</span></h5>
          <p className="drvAnswers">{it.shown.map(a => <code key={a}>{a}</code>)}{it.total > it.shown.length && <em> …ещё {it.total - it.shown.length}</em>}{it.open && <em className="drvWarn"> открытый шаблон: ход идёт на системное распознавание</em>}</p>
          <Group title="Мия отвечает" list={it.react} />
          <Group title="Мия повторяет верно (пропущен артикль)" list={it.recast} />
          <Group title="Почти верно: переспрос" list={it.nearPrompt} />
          <Group title="Почти верно: верная форма" list={it.nearRecast} />
        </div>
      ))}
      <div className="drvGroup drvEvents"><h5>События: если ответ не по сценарию</h5>{t.events.map(e => <p key={e.name}><i>{e.name}.</i> {e.text}</p>)}</div>
      <div className="drvGroup"><h5>Пит · подсказки по ступеням</h5>
        <ul>{t.hints.map(h => (h.text ? <li key={h.level} className="drvLine" data-voiced={h.voiced ? '1' : '0'}><span className="drvVoice">{h.voiced ? '🔊' : '🔇'}</span><span className="drvText">{h.level}. {h.text} <em className="drvChip">{h.manual ? 'вручную' : 'авто'}</em></span></li> : <li key={h.level} className="drvLine"><span className="drvVoice">·</span><span className="drvText"><small>{h.level}. подсказки нет: у хода нет «правильной фразы», Мия называет варианты</small></span></li>))}</ul>
      </div>
    </div>
  )
}

function Gaps({ r }) {
  const { gaps, summary } = r
  const item = (label, list, fmt) => list.length > 0 && (
    <details className="drvGap" open={list.length <= 5}>
      <summary><b>{label}</b> <span className="drvCount">{list.length}</span></summary>
      <ul>{list.map((g, i) => <li key={i}>{fmt(g)}</li>)}</ul>
    </details>
  )
  return (
    <div className="drvRight" data-testid="review-gaps">
      <div className="drvSum">
        <span>Ходов <b>{summary.turns}</b></span><span>Реплик <b>{summary.lines}</b></span><span>Озвучено <b>{summary.voiced}/{summary.lines}</b></span>
        <span className={summary.noRu ? 'drvBad' : ''}>Без перевода <b>{summary.noRu}</b></span><span className={summary.noVisual ? 'drvBad' : ''}>Без картинки <b>{summary.noVisual}</b></span>
        <span className={summary.errors ? 'drvBad' : ''}>Ошибок <b>{summary.errors}</b></span><span className={summary.warns ? 'drvWarn' : ''}>Замечаний <b>{summary.warns}</b></span>
      </div>
      {summary.ready ? <p className="drvReady">Всё на месте: переводы, озвучка, картинки, проверка чиста — финал готов.</p> : <p className="drvNeed">Чего не хватает</p>}
      {item('Замечания проверки', gaps.problems, p => <><b className={p.level === 'error' ? 'drvBad' : 'drvWarn'}>{p.level === 'error' ? 'ошибка' : 'замечание'}</b> <i>{p.path}</i>: {p.text}</>)}
      {item('Нет перевода', gaps.noRu, g => <><i>{g.where}</i>: «{g.text}»</>)}
      {item('Нет картинки хода', gaps.noVisual, id => <>ход «{id}»</>)}
      {item('Не озвучено', gaps.noVoice, g => <><i>{g.where}</i> ({g.who === 'pit' ? 'Пит' : 'Мия'}): «{g.text}»</>)}
      <details className="drvGap"><summary><b>Стандартные реплики</b> <span className="drvCount">нужны любому диалогу</span></summary>
        <Group title="Мия" list={r.defaults} />
        <Group title="Пит · чат до и после сцены" list={r.chat} />
        {r.pit.map(g => <Group key={g.level} title={g.level === 'hello' ? 'Пит · приветствие' : `Пит · подколки ${g.level === 'pick' ? '(ход без фразы)' : `ступень ${g.level}`}`} list={g.rows} />)}
      </details>
    </div>
  )
}

function DialogReview({ dialog, voice }) {
  const r = useMemo(() => buildReview(dialog, voice ?? dialog?.voice ?? {}), [dialog, voice])
  const turns = useMemo(() => { // номера и порядок — те же, что на холсте
    if (!dialog) return []
    return [1, 2].flatMap(visit => {
      const part = visitPart(dialog, visit)
      const order = orderTurns(part)
      const numOf = new Map(order.map(o => [o.turn.id, o.num]))
      const text = raw => String(raw).split(/[;,]\s*|→\s*/).map(x => x.trim()).filter(Boolean).map(x => (numOf.has(x) ? `#${numOf.get(x)} ${x}` : x)).join(', ')
      return order.map(o => {
        const t = r.turns.find(x => x.visit === visit && x.id === o.turn.id)
        return t && { ...t, key: `${visit}:${t.id}`, num: o.num, label: o.turn.label ?? '', events: turnEvents(o.turn), intents: t.intents.map((it, k) => ({ ...it, tone: toneOf(o.turn.intents[k]), nextText: text(it.next) })) }
      }).filter(Boolean)
    })
  }, [dialog, r])
  const [sel, setSel] = useState(null)
  if (!dialog) return <p className="drvEmpty">Диалога нет: выберите модуль с диалогом в финале, загрузите JSON или возьмите образец «Микафе».</p>
  return (
    <div className="drv">
      <Feed turns={turns} sel={sel ?? turns[0]?.key} onSel={setSel} />
      <div className="drvMid"><TurnCard t={turns.find(t => t.key === (sel ?? turns[0]?.key))} /></div>
      <Gaps r={r} />
    </div>
  )
}

export default memo(DialogReview)
