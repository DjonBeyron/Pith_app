import { useState, useEffect, useRef } from 'react'
import { Lock, LockOpen, KeyRound, Play } from 'lucide-react'
import MgNodeGlow from './MgNodeGlow.jsx'
import MgStars from './MgStars.jsx'

// Контур пятиугольника — тот же path, что в clip-path (lessons.css).
const FINAL_PATH = 'M 17.4 154.0 L 28.6 78.4 A 43.8 43.8 0 0 1 72.0 40.6 L 198.0 40.6 A 43.8 43.8 0 0 1 241.8 78.4 L 252.6 154.0 A 43.8 43.8 0 0 1 232.0 197.4 L 158.2 242.8 A 43.8 43.8 0 0 1 112.0 242.8 L 38.2 197.4 A 43.8 43.8 0 0 1 17.4 154.0 Z'

// Направления разлёта искр от замка (8 лучей по кругу).
const SPARK_DIRS = Array.from({ length: 8 }, (_, i) => {
  const a = (i / 8) * Math.PI * 2
  return { '--dx': `${Math.round(Math.cos(a) * 46)}px`, '--dy': `${Math.round(Math.sin(a) * 46)}px` }
})

// Замок залитый цветом: сплошной корпус, скважина-прорезь, дужка штрихом.
// open — та же дужка, сдвинута вправо: её левая нога в корпусе у правого
// края, дуга и свободный конец висят в воздухе справа (как 🔓 в референсе).
// overflow visible: открытая дужка выходит за viewBox справа — не режем её.
// Экспорт: ModuleGraph рисует этот же замок на уроках до прохождения диагностики.
// Свечение финала: закрыт / открыт / вспышка церемонии (MgNodeGlow.jsx)
const FINAL_GLOW = [{ name: 'closed', blur: 16 }, { name: 'open', blur: 22 }, { name: 'burst', blur: 18 }]

export function LockIcon({ open, size = 23 }) {
  return open ? <LockOpen size={size} /> : <Lock size={size} />
}

// Классический ключ-бегунок прогресс-бара
function KeyIcon() {
  return <KeyRound size={12} />
}

// Нод «Финал»: фиолетовый пятиугольник с замком и XP-прогрессом.
// Держит церемонию открытия: замок приближается, трясётся 4 раза,
// открывается со вспышкой deep-glow и неоновой обводкой, возвращается открытым.
export default function MgFinalNode({
  lesson, finalOpen, xpUnlock, earnedShow, xpPct,
  shine = false, // манящий блик: только после диагностики и пока финал закрыт
  renaming, renameInput, btns, nodeRef, knobRef, flashRef, onHover, onClick, onPlay, stars = 0,
}) {
  const [unlockAnim,    setUnlockAnim]    = useState(false)
  const [burst,         setBurst]         = useState(false)
  const [lockOpenShown, setLockOpenShown] = useState(finalOpen)
  // Финал открыт и церемония отыграла: замок-цель у бара исчезает, а в пилюле
  // вместо замка появляется кнопка ▶. При монтировании уже открытого — сразу true.
  const [chromeGone,    setChromeGone]    = useState(finalOpen)
  // Подсказка у замка-цели: наведение или тап — «нужен ключ»
  const [lockHint,      setLockHint]      = useState(false)
  const prevOpenRef = useRef(finalOpen)
  const hintTimer   = useRef(null)

  useEffect(() => () => clearTimeout(hintTimer.current), [])

  // Тап по замку: показать подсказку и спрятать через пару секунд
  // (stopPropagation — чтобы тап не запускал финальный урок)
  function pokeLock(e) {
    e.stopPropagation()
    if (finalOpen) return
    setLockHint(true)
    clearTimeout(hintTimer.current)
    hintTimer.current = setTimeout(() => setLockHint(false), 2200)
  }

  useEffect(() => {
    if (prevOpenRef.current === finalOpen) return
    prevOpenRef.current = finalOpen
    if (!finalOpen) {
      // Сброс прогресса — вернуть замок закрытым (асинхронно: правило хуков).
      // unlockAnim/burst гасим тоже: если сброс пришёл посреди церемонии
      // открытия, cleanup ниже отменит t2/t3, и без этой строки вспышка
      // "прилипала" бы навсегда (mgGlow--finalBurst никогда не снимался).
      const t = setTimeout(() => {
        setLockOpenShown(false); setChromeGone(false)
        setUnlockAnim(false); setBurst(false)
      }, 0)
      return () => clearTimeout(t)
    }
    const t0 = setTimeout(() => setUnlockAnim(true), 0)
    const t1 = setTimeout(() => { setLockOpenShown(true); setBurst(true) }, 1300)
    const t2 = setTimeout(() => setUnlockAnim(false), 2200)
    const t3 = setTimeout(() => setBurst(false), 3400)
    const t4 = setTimeout(() => setChromeGone(true), 3800) // церемония кончилась — прибрать
    return () => { clearTimeout(t0); clearTimeout(t1); clearTimeout(t2); clearTimeout(t3); clearTimeout(t4) }
  }, [finalOpen])

  const glowCls = `mgGlow ${finalOpen ? 'mgGlow--final--open' : 'mgGlow--final'}` +
    (burst ? ' mgGlow--finalBurst' : '') +
    (shine ? ' mgGlow--finalShine' : '')

  return (
    <div className={glowCls}>
      <div className="mgFinalHalo" />
      <MgNodeGlow id="mgGlowFinal" path={FINAL_PATH} size={270} layers={FINAL_GLOW} />
      <div
        ref={nodeRef}
        className={`mgNode mgNode--final${finalOpen ? ' mgNode--final--open' : ''}`}
        onMouseEnter={() => onHover(lesson.id)}
        onMouseLeave={() => onHover(null)}
        onClick={e => { e.stopPropagation(); onClick(lesson.id) }}
      >
        <div className="mgHexFill mgHexFill--final">
          {/* Вспышка в такт кружочку XP — класс ставит ModuleGraph напрямую
              (flashFinal), без ре-рендера схемы на каждое касание */}
          <span ref={flashRef} className="mgFinalFlash" aria-hidden="true" />
          {renaming ? renameInput : (
            <>
              {/* У открытого финала заголовок сидит ниже — ближе к центру формы */}
              <span className={`mgNodeTitle${chromeGone ? ' mgFinalTitleOpen' : ''}`}>{lesson.title}</span>
              {chromeGone ? (
                /* Церемония отыграла: пилюля и бар исчезли — кнопка запуска
                   по центру формы, текст статуса на месте линии прогресса */
                <>
                  <button
                    className="mgFinalPlayBtn"
                    onClick={e => { e.stopPropagation(); onPlay?.(lesson.id) }}
                  >
                    <Play size={16} fill="currentColor" />
                  </button>
                  {stars > 0 ? <MgStars value={stars} /> : <span className="mgFinalOpenText">Финальный урок открыт!</span>}
                </>
              ) : (
              <>
              {/* Плашка-«пилюля»: замок церемонии + статус доступа */}
              <div className={`mgFinalPill${finalOpen ? ' mgFinalPill--open' : ''}`}>
                <span className={`mgFinalPillLock${unlockAnim ? ' mgIconBadge--unlocking' : ''}`}>
                  <LockIcon open={lockOpenShown} size={30} />
                  {burst && (
                    <span className="mgLockSparks">
                      {SPARK_DIRS.map((d, i) => (
                        <span key={i} className="mgLockSpark" style={d} />
                      ))}
                    </span>
                  )}
                </span>
                <span className="mgFinalPillText">
                  {finalOpen ? 'Финальный урок открыт!' : 'Доступ закрыт'}
                </span>
              </div>
              {xpUnlock > 0 && (
                <div className="mgFinalXpWrap">
                  {/* Ключ едет по бару к замку у правого края; при открытии замок
                      откинут. Цифры — под баром. */}
                  <div className="mgFinalXpBarRow">
                    <div className="mgFinalXpTrack">
                      <div className="mgFinalXpBar">
                        <div className="mgFinalXpBarFill" style={{ width: xpPct + '%' }} />
                      </div>
                      {/* Ключ исчезает сразу, как бар дошёл до конца (finalOpen),
                          не дожидаясь конца церемонии */}
                      {/* Ключ едет «рельсом» во всю ширину трека: translateX(%) у
                          рельса = % ширины трека, то же, что left у ключа, но
                          transform'ом — без пересчёта раскладки каждый кадр */}
                      <span className="mgFinalXpRail" style={{ transform: `translateX(${xpPct}%)` }}>
                        <span ref={knobRef} className={`mgFinalXpKnob${finalOpen ? ' mgFinalXpKnob--gone' : ''}`}>
                          <KeyIcon />
                        </span>
                      </span>
                    </div>
                    <span
                      className={`mgFinalXpLock${finalOpen ? ' mgFinalXpLock--open' : ''}`}
                      onMouseEnter={() => { if (!finalOpen) setLockHint(true) }}
                      onMouseLeave={() => setLockHint(false)}
                      onClick={pokeLock}
                    >
                      <LockIcon open />
                      {lockHint && (
                        <span className="mgFinalLockTip">Нужен ключ, чтобы открыть</span>
                      )}
                    </span>
                  </div>
                  <span className="mgFinalXpLabel">
                    <span className="mgFinalXpNow">{earnedShow}</span> / {xpUnlock} XP
                  </span>
                </div>
              )}
              </>
              )}
              {btns}
            </>
          )}
        </div>
      </div>
      <svg className="mgNodeOutline" viewBox="0 0 270 270">
        <defs>
          <linearGradient id="mgOutlineFinal" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0"    stopColor="currentColor" stopOpacity="0.95" />
            <stop offset="0.55" stopColor="currentColor" stopOpacity="0.35" />
            <stop offset="1"    stopColor="currentColor" stopOpacity="0" />
          </linearGradient>
        </defs>
        <path d={FINAL_PATH} stroke="url(#mgOutlineFinal)" />
      </svg>
    </div>
  )
}
