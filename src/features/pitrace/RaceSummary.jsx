import { useEffect, useRef, useState } from 'react'
import { plateLite } from '../player/modules/rotate-phone/wordLanePlateExit.js'
import { startExit, exitMs } from '../rehearsal/rehearsalExit.js'
import { climbTitle } from './raceSim.js'
import RaceMetrics from './RaceMetrics.jsx'
import RaceAccuracyBar from './RaceAccuracyBar.jsx'
import { isMode } from './raceOnly.js'
import RacePhrasesWeak from './RacePhrasesWeak.jsx'
import RaceJournalLinks from './RaceJournalLinks.jsx'
import { useShowDebugUi } from '../player/useShowDebugUi.js'
import IntroXpRow from './intro/IntroXpRow.jsx'

// Итог гонки (CONCEPT_RACE.md, «Финиш») — плашка в стиле итога репетиции (RehearsalSummary.jsx: узор .wlTurn, блеск от центра, полёт при выходе rehearsalExit.js): разгон N/M, слух N/3, вершина — медаль, спуск ✓ / ✗, XP,
// над ними метрики (RaceMetrics.jsx, raceMetrics.js): точность по этапам, среднее время ответа, самое медленное слово, ловушки; под счётом «Самые слабые слова» — чипы слов обоих этапов от слабых к сильным (raceWeak.js, не больше 8), цвет по слабости, перевод мелко;
// в режимах этапов (raceOnly.MODES: «Пинг-понг + фразы + финал», «Пинг-понг + финал») строк «Вершина» и «Спуск» нет; был этап «Фразы» — строка «Фразы N/M» и под словами блок «Слабые фразы» (RacePhrasesWeak.jsx); вопрос «Ещё заезд?» и кнопки «Ещё заезд» (следующий план, run + 1) и «Нет». result — итог raceSim.reportRace или null, пока не посчитан; onAgain — null, если следующего плана нет (один раунд, шлифовка).
// onShown — итог показан (один раз): карточка игры прогревает озвучку следующего плана. (Не путать с features/race/RaceSummary.jsx — итогом супер-урока недельной гонки: это другая функция.)
// Экран итога на всю сцену (v3.3.118): заголовок «Встряхнём память: итог», счёт проходов, метрики двумя строками, список слов от слабых к сильным (строка: слово, перевод, пометка, цвет по слабости — стиль «Моей памяти»; у каждого слова — полоса точности RaceAccuracyBar.jsx, raceAccuracy.js), кнопки внизу.
// «Знакомство» (plan.intro — первая игра нового пользователя, intro/introPlan.js): фразы у игры нет, а строка XP есть, только когда XP за игру действительно начислен (intro/IntroXpRow.jsx), кнопка — «Дальше» (за игрой идёт вкладка «Моя память»). Обычная игра — без изменений.
// Под кнопками — «⬇ Скачать журнал игры · Скопировать» (RaceJournalLinks.jsx), только при отладочном интерфейсе: journal — dbg.enabled игры (RaceActs), или админ / player_debug_ui (useShowDebugUi, как «⬇ лог» в шапке).
const mark = d => (d === 'ok' ? '✓' : d === 'miss' ? '✗' : '—')
const EXAM_PIT = { free: 'свободен', mid: 'свободен', stay: 'остался в коробке' } // исход экзамена «Шкала памяти» (boss/bossTrophies.js): строки «Экзамен: трофеи N из M», «Забрала Мия K», «Пит …» — только если экзамен был (result.exam)

export default function RaceSummary({ plan, result, onAgain = null, onShown = null, onDone, journal = false, hold = false }) { // hold — экран собран, но скрыт (Пит договаривает реплику итога): показ — снятием атрибута, без новой раскладки
  const showJournal = useShowDebugUi() || journal
  const ref = useRef(null)
  const timer = useRef(0)
  const [lite] = useState(plateLite)
  const [leaving, setLeaving] = useState(false)
  useEffect(() => { if (!hold) onShown?.() }, [hold]) // eslint-disable-line react-hooks/exhaustive-deps -- «итог показан» — один раз, когда экран появился
  useEffect(() => () => clearTimeout(timer.current), [])
  const leave = () => { // «Нет» / «Готово»: окно улетает, игра опускается и растворяется, потом — завершение
    if (leaving) return
    setLeaving(true)
    startExit(ref.current, lite, true) // v3.3.117: окно итога уходит мягко (scale 0,9 + opacity), без полёта вверх
    timer.current = setTimeout(() => onDone?.(), exitMs(lite))
  }
  const r = result
  const twoStages = isMode(plan.round)
  return (
    <div ref={ref} className={`wlTurn rhScreen raceFinal raceSum${r?.gold ? ' raceSum--gold' : ''}${lite ? ' wlTurn--lite' : ''}${leaving && lite ? ' wlTurn--leave' : ''}`} data-testid="race-summary" data-leaving={leaving || undefined} data-hold={hold || undefined} aria-hidden={hold || undefined}>
      <div className="raceFinalHead"><div className="wlRevealLabel" data-testid="race-summary-title">Встряхнём память: итог{r?.gold ? ' · золото' : ''}</div>
      {!plan.intro && <div className="raceFinalPhrase" data-testid="race-summary-phrase">{plan.chunks.join(' ')}</div>}</div>
      <dl className="rhStats">
        <div className="raceFinalDup"><dt>Скажи слово</dt><dd data-testid="race-summary-sprint">{r ? `${r.sprint.hit}/${r.sprint.total}` : '…'}</dd></div>
        <div className="raceFinalDup"><dt>Назови перевод</dt><dd data-testid="race-summary-catch">{r ? `${r.catchOk}/${r.catchTotal}` : '…'}</dd></div>
        {r?.phrasesTotal > 0 && <div><dt>Фразы</dt><dd data-testid="race-summary-phrases">{`${r.phrasesOk}/${r.phrasesTotal}`}</dd></div>}
        {!twoStages && <div><dt>Вершина</dt><dd data-testid="race-summary-climb" data-medal={r?.medal}>{r ? climbTitle(r) : '…'}</dd></div>}
        {!twoStages && <div><dt>Спуск</dt><dd data-testid="race-summary-descent">{r ? mark(r.descent) : '…'}</dd></div>}
        {r?.exam && <div><dt>Экзамен: трофеи</dt><dd data-testid="race-summary-exam">{`${r.exam.got} из ${r.exam.max}`}</dd></div>}
        {r?.exam?.bonus && <div><dt>Бонус-круг</dt><dd data-testid="race-summary-exam-bonus">{`${r.exam.bonus.won} из ${r.exam.bonus.total}`}</dd></div>}
        {r?.exam && <div><dt>Забрала Мия</dt><dd data-testid="race-summary-exam-mia">{r.exam.lost}</dd></div>}
        {r?.exam && <div><dt>Пит</dt><dd data-testid="race-summary-exam-pit" data-outcome={r.exam.outcome}>{EXAM_PIT[r.exam.outcome]}</dd></div>}
        {plan?.starter && !r?.exam && plan.examLeft > 0 && <div><dt>До экзамена Мии</dt><dd data-testid="race-summary-exam-left">{`ещё ${plan.examLeft} ${plan.examLeft === 1 ? 'усвоенное слово' : 'усвоенных слова'}`}</dd></div>}
        {plan.post ? null : <>{plan.intro ? <IntroXpRow /> : <div><dt>XP</dt><dd data-testid="race-summary-xp">{r ? `+${r.xp}${r.capped ? ' (потолок дня)' : ''}` : '…'}</dd></div>}</>}
      </dl>
      <RaceMetrics metrics={r?.metrics} />
      {r?.weak?.length > 0 && (
        <section className="raceWeak" data-testid="race-weak">
          <h3 className="raceWeakTitle">Слова: от слабых к сильным</h3>
          <ul className="raceWeakList">{r.weak.map(w => <li key={w.text} className="raceWeakChip" data-tone={w.tone} data-note={w.note} data-testid="race-weak-chip"><span className="raceWeakText"><span className="raceWeakWord">{w.text}</span>{w.translation && <span className="raceWeakCap">{w.translation}</span>}</span><span className="raceWeakNote" data-testid="race-weak-note">{w.note}</span><RaceAccuracyBar acc={w.acc} /></li>)}</ul>
        </section>
      )}
      <RacePhrasesWeak phrases={r?.phrases} />
      <div className="rhBtns rhBtns--row raceFinalBtns">
        {onAgain && <button type="button" className="wlNext" onClick={onAgain} disabled={leaving} data-testid="race-again">Ещё раз</button>}
        <button type="button" className={onAgain ? 'wlNext rhGhost' : 'wlNext'} onClick={leave} disabled={leaving} data-testid="race-done">{onAgain ? 'Нет' : plan.intro && !plan.post ? 'Дальше' : 'Готово'}</button>
      </div>
      {showJournal && <RaceJournalLinks />}
    </div>
  )
}
