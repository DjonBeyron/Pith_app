import { useState } from 'react'
import { Brain } from 'lucide-react'
import { plural } from '../../shared/lib/plural.js'
import { setVacation } from '../../shared/api/memoryApi.js'
import SleepingBrain from './SleepingBrain.jsx'
import { titleFlicker } from './sparkTiming.js'
import RaceLaunch from './race/RaceLaunch.jsx'
import { useRaceReady } from './race/useRaceReady.js'
import '../../styles/learn-race.css'

// Шапка «Моей памяти» — главное действие по состоянию, одно:
// «Отпуск» (+ вернуться) | память пуста | «Сегодня повторяем слова» +
// «Повторить» | «Закрепить фразу» | «Памяти пора отдыхать» (всё на сегодня повторено: спящий мозг с «Z»).
// От низа шапки идёт ствол линий к ступеням (MemoryLadderWires.jsx). Главная кнопка одна — «Повторить» (карточки), на ней единственное число «пора повторить»
// (решение владельца 2026-12-28). Игра «Встряхни память» — вторая строка под ней, заметно меньше (race/RaceLaunch: «или сыграй: …» / «игра откроется через N слов» /
// «Продолжить игру»); когда памяти пора отдыхать, строка игры остаётся («можно сыграть: …»). В отпуске и при пустой памяти её нет.
// «Скажи вслух» в шапке нет (и у админа): она живёт в окне слова (LearnWordSheet) и в итоге повторения (review/ReviewSayAloud).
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
  const race = useRaceReady(!view.vacation && !view.empty) // готовность игры «Встряхни память»: одна загрузка на шапку
  // Строка игры под главным действием; main — над ней есть главная кнопка (иначе строка не начинается с «или»). Пока готовность не известна — ничего (без мигания)
  const game = main => <RaceLaunch race={race} isAdmin={isAdmin} onChanged={onChanged} main={main} />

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
      <Hero title="Сегодня повторяем слова" sub="чтобы они ушли в долгую память">
        <Cta onClick={onStart}><Brain className="lrCtaIcon" size={16} aria-hidden="true" />Повторить<span className="lrCtaCount">{words(picked.length)}</span></Cta>
        {game(true)}
      </Hero>
    )
  }
  if (phrase) {
    return (
      <Hero mod=" lrMainPhrase" title="Сегодня закрепляем фразу" sub={`Ты уверенно вспоминаешь все слова «${phrase.title}» — собери её целиком`}>
        <Cta onClick={onStart}>Закрепить фразу</Cta>
        {game(true)}
      </Hero>
    )
  }
  return (
    <Hero mod=" lrMainDone" flash title="Памяти пора отдыхать" sub="Сегодня все слова записаны в твою память">
      <SleepingBrain />
      {game(false)}
    </Hero>
  )
}
