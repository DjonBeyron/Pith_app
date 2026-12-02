import { memo, useMemo } from 'react'
import { buildReview } from './reviewModel.js'
import { FIELD_NAMES } from './reviewModel.js'
import '../../../styles/dialog-review.css'

// «Разбор» финала-диалога (админ): весь диалог без говорения. Сверху — сводка и ЧЁТКИЙ список «чего не хватает» (нет перевода, нет озвучки, нет картинки хода, замечания линтера),
// ниже — ходы: реплики Мии с переводом и значком озвучки, допустимые ответы (развёрнутые шаблоны), реакции, возвраты, подсказки Пита по ступеням, стандартные реплики движка.
// dialog — JSON pit-dialog; voice — карта озвучки (по умолчанию dialog.voice).
const Line = ({ r }) => (
  <li className="drvLine" data-voiced={r.voiced ? '1' : '0'}>
    <span className="drvVoice" title={r.voiced ? 'озвучено' : 'не озвучено'}>{r.voiced ? '🔊' : '🔇'}</span>
    <span className="drvText">{r.text}</span>
    {r.ru ? <span className="drvRu">{r.ru}</span> : r.who === 'mia' ? <span className="drvMissing">нет перевода</span> : null}
  </li>
)

const Group = ({ title, list }) => (list?.length ? <div className="drvGroup"><h5>{title}</h5><ul>{list.map((r, i) => <Line key={`${i}-${r.text}`} r={r} />)}</ul></div> : null)

function Gaps({ gaps, summary }) {
  const item = (label, list, fmt) => list.length > 0 && (
    <details className="drvGap" open={list.length <= 6}>
      <summary><b>{label}</b> <span className="drvCount">{list.length}</span></summary>
      <ul>{list.map((g, i) => <li key={i}>{fmt(g)}</li>)}</ul>
    </details>
  )
  return (
    <div className={`drvGaps${summary.ready ? ' is-ok' : ''}`} data-testid="review-gaps">
      <div className="drvSum">
        <span>Ходов: <b>{summary.turns}</b></span>
        <span>Реплик: <b>{summary.lines}</b></span>
        <span>Озвучено: <b>{summary.voiced}/{summary.lines}</b></span>
        <span className={summary.noRu ? 'drvBad' : ''}>Без перевода: <b>{summary.noRu}</b></span>
        <span className={summary.noVoice ? 'drvBad' : ''}>Без озвучки: <b>{summary.noVoice}</b></span>
        <span className={summary.noVisual ? 'drvBad' : ''}>Без картинки: <b>{summary.noVisual}</b></span>
        <span className={summary.errors ? 'drvBad' : ''}>Ошибок линтера: <b>{summary.errors}</b></span>
        <span>Предупреждений: <b>{summary.warns}</b></span>
      </div>
      {summary.ready ? <p className="drvReady">Всё на месте: переводы, озвучка, картинки, линтер чист — финал готов.</p> : <p className="drvNeed">Чего не хватает:</p>}
      {item('Нет перевода', gaps.noRu, g => <><i>{g.where}</i>: «{g.text}»</>)}
      {item('Не озвучено', gaps.noVoice, g => <><i>{g.where}</i> ({g.who === 'pit' ? 'Пит' : 'Мия'}): «{g.text}»</>)}
      {item('Нет картинки хода', gaps.noVisual, id => <>ход «{id}»</>)}
      {item('Замечания линтера', gaps.problems, p => <><b className={p.level === 'error' ? 'drvBad' : 'drvWarn'}>{p.level === 'error' ? 'ошибка' : 'предупреждение'}</b> <i>{p.path}</i>: {p.text}</>)}
    </div>
  )
}

function Turn({ t }) {
  return (
    <section className="drvTurn" data-testid={`review-turn-${t.id}`}>
      <header>
        <b>«{t.id}»</b>
        {t.role && <span className="drvChip">{t.role}</span>}
        {t.visual && <span className="drvChip drvChip--vis">картинки: {t.visual.items?.join(' · ')}</span>}
        <span className="drvNext">→ {t.next}</span>
      </header>
      {Object.entries(t.mia).map(([f, list]) => <Group key={f} title={`Мия · ${FIELD_NAMES[f]}`} list={list} />)}
      {t.intents.map(it => (
        <div key={it.id} className="drvIntent">
          <h5>Ответ ученика «{it.id}» {it.flags.map(f => <span key={f} className="drvChip drvChip--flag">{f}</span>)} <span className="drvNext">→ {it.next}</span></h5>
          <p className="drvAnswers">{it.shown.map(a => <code key={a}>{a}</code>)}{it.total > it.shown.length && <em> …ещё {it.total - it.shown.length}</em>}{it.open && <em className="drvWarn"> открытый шаблон: ход идёт на системное распознавание</em>}</p>
          <Group title="Мия · реакция" list={it.react} />
          <Group title="Мия · повтор верно (если пропущен артикль)" list={it.recast} />
          <Group title="Мия · почти верно" list={it.nearRecast} />
        </div>
      ))}
      <div className="drvGroup"><h5>Пит · подсказки по ступеням</h5>
        <ol>{t.hints.map(h => (h.text ? <li key={h.level} className="drvLine" data-voiced={h.voiced ? '1' : '0'}><span className="drvVoice">{h.voiced ? '🔊' : '🔇'}</span><span className="drvText">{h.text}</span><span className="drvChip">{h.manual ? 'вручную' : 'авто'}</span></li> : <li key={h.level} className="drvLine"><span className="drvRu">ступень {h.level}: нет фразы-эталона — Пит называет варианты ответа</span></li>))}</ol>
      </div>
    </section>
  )
}

function DialogReview({ dialog, voice }) {
  const r = useMemo(() => buildReview(dialog, voice ?? dialog?.voice ?? {}), [dialog, voice])
  if (!dialog) return <p className="drvEmpty">Диалога нет: выберите модуль с диалогом в финале, загрузите JSON или возьмите образец «Микафе».</p>
  return (
    <div className="drv" data-testid="dialog-review">
      <Gaps gaps={r.gaps} summary={r.summary} />
      {r.turns.map((t, i) => (
        <div key={`${t.visit}:${t.id}`}>
          {t.visit === 2 && r.turns[i - 1]?.visit !== 2 && <h4 className="aspH" data-testid="dr-revisit">Второй визит (через два дня): новое содержание той же сцены</h4>}
          <Turn t={t} />
        </div>
      ))}
      <section className="drvTurn">
        <header><b>Стандартные реплики движка</b><span className="drvNext">нужны любому диалогу</span></header>
        <Group title="Мия" list={r.defaults} />
        <Group title="Пит · чат до и после сцены (кружок, голосовые, заключения)" list={r.chat} />
        {r.pit.map(g => <Group key={g.level} title={g.level === 'hello' ? 'Пит · приветствие в мини-чате' : `Пит · подколки ${g.level === 'pick' ? '(ход без фразы)' : `ступень ${g.level}`}`} list={g.rows} />)}
      </section>
    </div>
  )
}

export default memo(DialogReview)
