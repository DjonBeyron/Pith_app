import { useState } from 'react'
import { Brain } from 'lucide-react'
import { plural } from '../../shared/lib/plural.js'
import { setVacation } from '../../shared/api/memoryApi.js'
import SleepingBrain from './SleepingBrain.jsx'
import { titleFlicker } from './sparkTiming.js'
import SayAloudLaunch from './say-aloud/SayAloudLaunch.jsx'
import RaceLaunch from './race/RaceLaunch.jsx'
import { useRaceReady } from './race/useRaceReady.js'
import '../../styles/learn-race.css'

// Шапка «Моей памяти» — главное действие по состоянию, одно:
// «Отпуск» (+ вернуться) | память пуста | «Сегодня повторяем N слов» +
// «Повторить» | «Закрепить фразу» | «Памяти пора отдыхать» (всё на сегодня повторено: спящий мозг с «Z»).
// От низа шапки идёт ствол линий к ступеням (MemoryLadderWires.jsx). Под главным действием — вторичная «Скажи вслух» (SayAloudLaunch, видна при ≥ 3 слов с переводом);
// когда памяти пора отдыхать, она единственное действие. Рядом — вход в игру «Встряхнём память» (race/RaceLaunch: кнопка с названием игры и числом слов «пора» / «нужно ещё N слов»); в отпуске и при пустой памяти его нет
const fmtDate = d => new Date(`${d}T12:00:00`).toLocaleDateString('ru', { day: 'numeric', month: 'long' })
const words = n => `${n} ${plural(n, 'слово', 'слова', 'слов')}`

// Кнопка-призыв: сама кнопка + три обводки вокруг (вспыхивают по очереди,
// стили — learn.css; обёртка нужна, потому что у кнопки overflow: hidden)
function Cta({ onClick, children }) {
  return (
    <span className="lrCtaWrap">
      <button className="lrCta" onClick={onClick}>{children}</button>
      <i className="lrCtaRing lrCtaRing--1" aria-hidden="true" />
      <i className="lrCtaRing lrCtaRing--2" aria-hidden="true" />
      <i className="lrCtaRing lrCtaRing--3" aria-hidden="true" />
    </span>
  )
}

// flash — заголовок «замыкает» как неисправная проводка (режим сна), в такт искрам разорванного кабеля: копия текста
// в ::after через data-text мигает зелёным, сам текст дёргается по opacity (p — с главным разрядом, вложенный span — с
// дугой); периоды и сдвиги --p/--d те же, что у искр (sparkTiming.js), стили — learn-sleep-title.css. Для скринридера
// текст один
function Hero({ mod = '', title, sub, flash = false, children }) {
  return (
    <div className={'lrMain' + mod}>
      {flash
        ? <p className="lrMainTitle" data-text={title} style={titleFlicker.bolt}><span className="lrMainFlick" style={titleFlicker.arc}>{title}</span></p>
        : <p className="lrMainTitle">{title}</p>}
      {sub && <p className="lrMainSub">{sub}</p>}
      {children}
    </div>
  )
}

export default function LearnMainAction({ view, onStart, onChanged, isAdmin = false }) {
  const [busy, setBusy] = useState(false)
  const race = useRaceReady(!view.vacation && !view.empty) // готовность игры «Встряхнём память»: одна загрузка на шапку
  // Вторичные игры под главным действием. «Скажи вслух» остаётся только там, где «Встряхнём память» ещё не собирается (слов меньше шести или данные не загрузились) — решение владельца 2026-12-02:
  // две игровые кнопки рядом путают, а новичку с 3–5 словами нужна хоть одна игра. Пока готовность не известна — ни одной (без мигания)
  const games = <>{race.ready && !race.ready.ok && <SayAloudLaunch view={view} />}<RaceLaunch race={race} isAdmin={isAdmin} onChanged={onChanged} /></>

  if (view.vacation) {
    async function back() {
      setBusy(true)
      const res = await setVacation(false)
      setBusy(false)
      if (res?.ok) onChanged()
    }
    return (
      <Hero mod=" lrMainVacation" title="Ты в отпуске 🌴"
        sub={`Повторения на паузе с ${fmtDate(view.vacation.since)}. Вернёшься — сроки сдвинутся, долга не будет`}>
        <button className="lrBtn lrBtnMain" disabled={busy} onClick={back}>Вернуться из отпуска</button>
      </Hero>
    )
  }
  if (view.empty) {
    return <Hero title="Память пока пуста" sub="Пройди урок-слово в любой фразе — завтра повторим его здесь" />
  }
  const { picked, phrase } = view.today
  if (picked.length) {
    return (
      <Hero title={`Сегодня повторяем ${words(picked.length)}`} sub="чтобы они ушли в долгую память">
        <Cta onClick={onStart}><Brain className="lrCtaIcon" size={16} aria-hidden="true" />Повторить<span className="lrCtaCount">{words(picked.length)}</span></Cta>
        {games}
      </Hero>
    )
  }
  if (phrase) {
    return (
      <Hero mod=" lrMainPhrase" title="Сегодня закрепляем фразу" sub={`Ты уверенно вспоминаешь все слова «${phrase.title}» — собери её целиком`}>
        <Cta onClick={onStart}>Закрепить фразу</Cta>
        {games}
      </Hero>
    )
  }
  return (
    <Hero mod=" lrMainDone" flash title="Памяти пора отдыхать" sub="Сегодня все слова записаны в твою память">
      <SleepingBrain />
      {games}
    </Hero>
  )
}
