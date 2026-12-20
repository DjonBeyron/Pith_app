import { memo } from 'react'
import { Check, LifeBuoy, Minus, Star } from 'lucide-react'
import '../../../styles/dialog-report.css'

// «Картинка» Пита в чате после кафе (владелец 2026-12-09): итог сцены одной инфографикой — будто Пит сам составил табличку и прислал снимком. По сути вёрстка, по виду — картинка
// (скруглённая карточка без пузыря текста, «подпись» Пита внизу). Данные — dialogChatText.reportData: звёзды, что сказано, части фразы, счётчики, награда.
const STATE = { self: { text: 'без подсказки', Icon: Check }, helped: { text: 'с подсказкой', Icon: LifeBuoy }, missed: { text: 'пока нет', Icon: Minus } }

function DialogReportCard({ data }) {
  return (
    <div className="playerMsgRow dlgRow">
      <figure className="dlgRep" data-testid="dialog-report">
        <header className="dlgRepHead">
          <span className="dlgRepTitle">{data.title}<small>разбор Пита</small></span>
          {data.stars && <span className="dlgRepStars" aria-label={`звёзд: ${data.stars.count} из ${data.stars.total}`}>{Array.from({ length: data.stars.total }, (_, i) => <Star key={i} size={20} data-on={i < data.stars.count ? '' : undefined} />)}</span>}
        </header>
        {data.said.length > 0 && (
          <section className="dlgRepBlock">
            <h5>Сказано в кафе</h5>
            <ul className="dlgRepSaid">{data.said.map(t => <li key={t}><Check size={13} /><span>{t}{data.saidRu?.[t] && <i>{data.saidRu[t]}</i>}</span></li>)}</ul>
          </section>
        )}
        {data.gaps?.length > 0 && (
          <section className="dlgRepBlock" data-testid="dialog-report-gaps">
            <h5>Не прозвучало</h5>
            <ul className="dlgRepGaps">{data.gaps.map((g, i) => (
              <li key={i}>{g.words.map((x, j) => x.miss ? <mark key={j} className="dlgRepGap">{x.w}</mark> : <span key={j}>{x.w}</span>)}{g.ru && <i>{g.ru}</i>}</li>
            ))}</ul>
          </section>
        )}
        {data.order?.length > 0 && (
          <section className="dlgRepBlock" data-testid="dialog-report-order">
            <h5>Порядок слов</h5>
            <ul className="dlgRepGaps">{data.order.map((o, i) => <li key={i}><s>{o.heard}</s><span>→</span><b>{o.right}</b>{o.ru && <i>{o.ru}</i>}</li>)}</ul>
          </section>
        )}
        {data.words?.length > 0 && (
          <section className="dlgRepBlock" data-testid="dialog-report-words">
            <h5>Слова модуля</h5>
            <ul className="dlgRepWords">{data.words.map(x => <li key={x.w} data-used={x.used ? '' : undefined}>{x.used ? <Check size={13} /> : <Minus size={13} />}{x.w}</li>)}</ul>
          </section>
        )}
        {data.goals.length > 0 && (
          <section className="dlgRepBlock">
            <h5>Главное из модуля</h5>
            <table className="dlgRepTable"><tbody>
              {data.goals.map(g => { const s = STATE[g.state]; return <tr key={g.label} data-s={g.state}><th>{g.label}</th><td><s.Icon size={13} />{s.text}</td></tr> })}
            </tbody></table>
          </section>
        )}
        {data.extras?.length > 0 && (
          <section className="dlgRepBlock" data-testid="dialog-report-extras">
            <h5>Сверх моей просьбы</h5>
            <p className="dlgRepExtra">{data.extras.join(', ')}. Взято больше, чем я просил, но это тоже хорошо: согласие на английском прозвучало</p>
          </section>
        )}
        <div className="dlgRepNums">
          <span><b>{data.helps}</b>подсказок</span>
          <span><b>{data.unclear}</b>переспросов</span>
          {data.xp > 0 && <span className="dlgRepXp"><b>+{data.xp}</b>XP</span>}
        </div>
        <figcaption className="dlgRepSign">составил Пит</figcaption>
      </figure>
    </div>
  )
}

export default memo(DialogReportCard)
