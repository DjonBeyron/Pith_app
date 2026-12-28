import { useState, useEffect, useRef, useCallback } from 'react'
import { Check, Play } from 'lucide-react'
import { useAdmin } from '../../app/AdminContext.jsx'
import XpFlight, { FLIGHT_DELAY_MS } from './XpFlight.jsx'
import ChainLines from './ChainLines.jsx'
import MgFinalNode, { LockIcon } from './MgFinalNode.jsx'
import MgStartNode from './MgStartNode.jsx'
import MgLessonBody from './MgLessonBody.jsx'
import { wordKey } from '../../shared/lib/wordAudio/wordKey.js'
import { useLessonsProgress } from './useLessonsProgress.js'
import LessonLockedHint from './LessonLockedHint.jsx'
import { preloadSounds, playSound, unlockAudio } from '../../shared/lib/sounds.js'
import { useChainScroll } from './useChainScroll.js'
import { useChainArcs } from './useChainArcs.js'
import { MgBtns, MgRenameInput } from './MgControls.jsx'

// Пауза «явного превращения» старта: столько он виден непройденным (серым)
// после выхода из диагностики/попапа, потом плавно зеленеет.
// Меньше FLIGHT_DELAY_MS/2 (попап-кейс): озеленение стартует до полёта кружков.
const START_REVEAL_MS = 500

// Сколько живёт анимация снятия замков: задержка последней карточки
// (90мс × номер) + сам блеск 0.7с, с запасом — чтобы класс не сняли на полпути
const UNLOCK_ANIM_MS = 1800

// Наведение нужно только админу (кнопки на карточке). У ученика на телефоне тап даёт
// эмулированный mouseenter — без этого он зря перерисовывал бы всю схему
const noop = () => {}


export default function ModuleGraph({
  lessons,
  completedIds = new Set(),
  justCompleted = null,
  priorities = null, // Map<lessonId, 'high'|'medium'|'low'> из анализа знаний; null у урока = без полоски
  stars = null,      // Map<lessonId, 1..3> — звёзды пройденных обычных уроков (лучший результат)
  memory = null,     // Map<word, 1..5> — шаг памяти слова (сила памяти после прохождения)
  unlocked = false,  // уроки открыты без диагностики (см. moduleUnlock.js)
  onUnlock,          // нажали «Всё равно разблокировать» в попапе закрытого урока
  animHold = false,  // true (попап-легенда открыт) — пульс/полёт XP/озеленение линий ждут закрытия
  animShort = false, // true (попап только что закрыт) — офсет анимации вдвое короче
  onFlightDone,
  onPlay, onEdit, onDelete, onRename, onTogglePublished, onResetLesson, onMarkDoneLesson,
  onMove,            // (id, dir) — админ переставляет урок на шаг выше/ниже
}) {
  const { isAdmin } = useAdmin()
  const [hovered,  setHovered]  = useState(null)
  const [tapped,   setTapped]   = useState(null)
  const [renaming, setRenaming] = useState(null)
  const [draft,    setDraft]    = useState('')
  const [lockedHint, setLockedHint] = useState(false)
  // Замки снимаются прямо сейчас: карточки по очереди переходят в «открыто».
  // Только на этот сеанс — при следующем заходе уроки просто открыты
  const [unlockAnim, setUnlockAnim] = useState(false)
  const unlockTimer = useRef(null)
  // Полёт XP из только что пройденного урока к ключу-бегунку финала.
  const [flight,     setFlight]     = useState(null)
  const [delivered,  setDelivered]  = useState(0)

  const scrollRef    = useRef(null)
  const containerRef = useRef(null)
  const startRef     = useRef(null)
  const finalRef     = useRef(null)
  const knobRef      = useRef(null)
  const flashRef     = useRef(null)
  const lessonRefs   = useRef([])

  // Геометрия линий (пути для ChainLines и маршруты полёта XP) — useChainArcs.js
  // arcsReady — было ли уже хоть одно измерение: пока false, схема скрыта
  // (opacity), чтобы узлы не появлялись раньше соединяющих их линий.
  const { arcs, ready: arcsReady } = useChainArcs({ containerRef, startRef, finalRef, lessonRefs })

  // Начатые уроки (без старта и финала) → процент: полоска вместо подписи.
  // Пока не пришли — схема скрыта вместе с линиями (полоска не дорисовывается)
  const { map: progress, ready: progressReady } = useLessonsProgress(lessons.slice(1, -1).map(l => l.id))

  // Сборка полёта XP: маршрут по нарисованным линиям + цель (ключ-бегунок бара).
  // animHold: пока открыт попап-легенда, полёт не стартует — эффект перезапустится
  // после закрытия (animHold в deps) и анимация пойдёт с начала.
  useEffect(() => {
    if (!justCompleted || flight || !arcs.length || animHold) return
    const idx = lessons.findIndex(l => l.id === justCompleted.id)
    if (idx === -1 || idx === lessons.length - 1 || justCompleted.xp <= 0) {
      onFlightDone?.()
      return
    }
    const rights = arcs.filter(a => a.side === 'right')
    let flightPaths
    if (idx === 0) {
      // Старт: сначала по левой линии к первому уроку, потом по его правой к финалу.
      const left = arcs.find(a => a.side === 'left')
      flightPaths = [left?.d, rights[0]?.d].filter(Boolean)
    } else {
      flightPaths = rights[idx - 1] ? [rights[idx - 1].d] : []
    }
    if (!flightPaths.length) { onFlightDone?.(); return }
    // Пауза перед полётом: сначала пульс «урок пройден», потом кружки.
    // После попапа-легенды пользователь уже подождал — офсет вдвое короче.
    const t = setTimeout(() => {
      setDelivered(0)
      setFlight({ paths: flightPaths, amount: justCompleted.xp })
    }, animShort ? FLIGHT_DELAY_MS / 2 : FLIGHT_DELAY_MS)
    return () => clearTimeout(t)
  }, [justCompleted, arcs, animHold]) // eslint-disable-line react-hooks/exhaustive-deps

  // Явное превращение старта: пока false — старт (и его линии/точки) в исходном
  // сером виде; через START_REVEAL_MS после снятия паузы попапа стартует
  // озеленение (CSS-transition), пульс и прорисовка линий.
  const [startReveal, setStartReveal] = useState(false)
  const startJustId = !!justCompleted && lessons[0] && justCompleted.id === lessons[0].id
  useEffect(() => {
    if (!startJustId || animHold) {
      const t = setTimeout(() => setStartReveal(false), 0)
      return () => clearTimeout(t)
    }
    const t = setTimeout(() => setStartReveal(true), START_REVEAL_MS)
    return () => clearTimeout(t)
  }, [startJustId, animHold])

  // «Затишье» блеска: во время скролла и полёта XP анимация блика на паузе и
  // погашена — перерисовки блика не конкурируют со скроллом/кружками (лагало).
  // Класс --scrolling ставится прямо на элемент (classList), а НЕ через
  // useState: раньше каждое начало и конец прокрутки давало полный ре-рендер
  // схемы (все карточки, линии) + замер раскладки useChainArcs после коммита —
  // на слабом Android 0.3–0.7 с главного потока ровно в момент, когда палец
  // начинает листать, и скролл «не брался». Без состояния — ни ре-рендера, ни замера
  const calmTimer = useRef(null)
  const handleScroll = useCallback(() => {
    const el = scrollRef.current
    if (el) el.classList.add('moduleGraphScroll--scrolling')
    clearTimeout(calmTimer.current)
    calmTimer.current = setTimeout(() => scrollRef.current?.classList.remove('moduleGraphScroll--scrolling'), 180)
  }, [])
  useEffect(() => {
    // Фолбэк-скроллер — окно (см. useChainScroll): слушаем и его
    window.addEventListener('scroll', handleScroll, { passive: true })
    return () => {
      window.removeEventListener('scroll', handleScroll)
      clearTimeout(calmTimer.current)
      clearTimeout(unlockTimer.current)
    }
  }, [handleScroll])

  // Вспышка финала в такт касанию кружочка (снять класс → кадр → надеть заново,
  // чтобы CSS-анимация перезапускалась на каждом прилёте). Прямо на элементе,
  // не через состояние: раньше каждое касание давало три ре-рендера ВСЕЙ
  // схемы (карточки, линии, ноды) посреди полёта — на слабом Android рывки
  const flashFinal = useCallback(() => {
    const el = flashRef.current
    if (!el) return
    el.classList.remove('mgFinalFlash--on')
    requestAnimationFrame(() => el.classList.add('mgFinalFlash--on'))
  }, [])

  // Скролл после урока: урок к верху экрана + плавный проезд к финалу (useChainScroll).
  const scrollToFinal = useChainScroll({
    justCompleted, lessons, scrollRef, innerRef: containerRef, startRef, finalRef, lessonRefs,
  })

  // Актуальное положение ключа-бегунка прогресс-бара — кружочки доводятся точно в него.
  const getKnobPoint = useCallback(() => {
    if (!knobRef.current || !containerRef.current) return null
    const kr = knobRef.current.getBoundingClientRect()
    const cr = containerRef.current.getBoundingClientRect()
    return { x: kr.left + kr.width / 2 - cr.left, y: kr.top + kr.height / 2 - cr.top }
  }, [])

  if (!lessons.length) return null
  const n       = lessons.length
  const start   = lessons[0]
  const final_  = lessons[n - 1]
  const middle  = lessons.slice(1, n - 1)
  // Сброс ref-коллекции карточек перед рендером: сами ref'ы пишутся в
  // ref-коллбэках при коммите — это сбор ссылок, а не чтение в рендере
  // eslint-disable-next-line react-hooks/refs
  lessonRefs.current = []

  const startDone  = completedIds.has(start.id)
  // Только что пройденный старт показывается НЕпройденным, пока попап открыт
  // И ещё START_REVEAL_MS после — потом классы --done вешаются и озеленение
  // проигрывается плавно (transition в CSS)
  const startHold      = startJustId && animHold
  const startDoneShown = startDone && (!startJustId || startReveal)
  // Порог открытия финала — сумма XP всех уроков модуля (старт + обычные).
  // Прогресс — XP только за пройденные уроки этого модуля.
  const nonFinal   = lessons.slice(0, n - 1)
  const xpUnlock   = nonFinal.reduce((s, l) => s + (l.lessonXp ?? 0), 0)
  // Открыли уроки без диагностики — доля Старта засчитывается в порог, иначе
  // финал недостижим навсегда: его XP входит в xpUnlock, а набрать его негде.
  // В профиль и рейтинг при этом не уходит ничего, и сам Старт остаётся
  // непройденным (серым). Пройдёт его позже — слагаемое исчезнет, а earnedXp
  // вырастет ровно на столько же: итог не дрогнет и бар не прыгнет
  const startSkipXp = unlocked && !completedIds.has(start.id) ? (start.lessonXp ?? 0) : 0
  const earnedXp   = nonFinal.reduce((s, l) => s + (completedIds.has(l.id) ? (l.lessonXp ?? 0) : 0), 0) + startSkipXp
  // Тот же зачёт для модуля без XP: там порогом служит «все уроки пройдены»
  const allDone    = nonFinal.every(l => completedIds.has(l.id) || (unlocked && l.id === start.id))
  // Пока XP «летит», недоставленная часть не показана — бар растёт по мере прилёта.
  const inFlight   = justCompleted ? Math.max(0, justCompleted.xp - delivered) : 0
  const earnedShow = Math.max(0, earnedXp - inFlight)
  const finalOpen  = xpUnlock > 0 ? earnedShow >= xpUnlock : allDone
  const xpPct      = xpUnlock > 0 ? Math.min(100, Math.round(earnedShow / xpUnlock * 100)) : (allDone ? 100 : 0)

  // Снятие замков: попап закрывается, и уроки волной переходят в «открыто».
  // Полёта XP здесь нет и быть не должно — Старт не пройден, а его доля просто
  // засчитана в пороге финала (см. startSkipXp)
  function handleUnlock() {
    setLockedHint(false)
    onUnlock?.()
    setUnlockAnim(true)
    clearTimeout(unlockTimer.current)
    unlockTimer.current = setTimeout(() => setUnlockAnim(false), UNLOCK_ANIM_MS)
  }

  function startRename(e, id, title) { e.stopPropagation(); setRenaming(id); setDraft(title) }
  function commitRename() { if (renaming && draft.trim()) onRename(renaming, draft.trim()); setRenaming(null) }
  function handleClick(id) {
    if (renaming === id) return
    // Не-админ: пока диагностика (Старт) не пройдена, остальные уроки
    // визуально «под замком» (locked выше) — раньше замок был декорацией,
    // сам клик всё равно запускал урок. Теперь блокируем и объясняем почему.
    // Звук — синхронно в самом тапе (жест), а не в эффекте окна: на iOS
    // play() вне жеста у свежего элемента стартовал с задержкой ~700 мс.
    // preloadSounds() идемпотентен — создаст элемент, если первого касания
    // (usePreloadSoundsOnTap) ещё не было
    if (!isAdmin && id !== start.id && !startDoneShown && !unlocked) { preloadSounds(); unlockAudio(); playSound('lesson-locked', 'тап по закрытому уроку'); setLockedHint(true); return }
    // У не-админа нет управляющих кнопок — клик по блоку сразу запускает урок.
    if (!isAdmin) { onPlay(id); return }
    if (window.matchMedia('(hover: none)').matches) setTapped(p => p === id ? null : id)
    else onPlay(id)
  }

  // Элементы (не компоненты!) — сами MgBtns/MgRenameInput вынесены в
  // MgControls.jsx (react-hooks/static-components)
  const renameInputEl = (
    <MgRenameInput draft={draft} onDraft={setDraft}
      onCommit={commitRename} onCancel={() => setRenaming(null)} />
  )
  // i — индекс среди обычных уроков (middle): крайние не двигаются за Старт/Финал
  const btnsFor = (l, kind, i = -1) => (
    <MgBtns l={l} kind={kind} isAdmin={isAdmin}
      show={hovered === l.id || tapped === l.id}
      canUp={i > 0} canDown={i >= 0 && i < middle.length - 1}
      onPlay={onPlay} onEdit={onEdit} onRenameStart={startRename}
      onResetLesson={onResetLesson} onMarkDoneLesson={onMarkDoneLesson} onTogglePublished={onTogglePublished}
      onDelete={onDelete} onMove={onMove} clearTap={() => setTapped(null)} />
  )

  // animHold (попап-легенда открыт): граф спрятан (--held) — попап появляется на
  // ровном тёмном фоне без «моргания» перехода плеер→схема; после закрытия проявляется
  // Рамка вокруг скролла — ради постоянного мягкого гашения краёв
  // (.moduleGraphEdge, см. module-graph-layout.css)
  return (
    <div className="moduleGraphFrame">
    <div className="moduleGraphEdge moduleGraphEdge--top" aria-hidden="true" />
    <div className="moduleGraphEdge moduleGraphEdge--bottom" aria-hidden="true" />
    <div ref={scrollRef}
      className={`moduleGraphScroll${animHold || !arcsReady || !progressReady ? ' moduleGraphScroll--held' : ''}${justCompleted ? ' moduleGraphScroll--calm' : ''}`}
      onScroll={handleScroll}
      onClick={() => setTapped(null)}>
      <div ref={containerRef} className="moduleGraphInner">

        {/* ── START ── */}
        <MgStartNode
          lesson={start}
          done={startDoneShown}
          pulse={startJustId && !animHold && startReveal}
          renaming={renaming === start.id}
          renameInput={renameInputEl}
          btns={btnsFor(start, 'start')}
          nodeRef={startRef}
          onHover={isAdmin ? setHovered : noop}
          onClick={handleClick}
          onPlay={onPlay}
        />

        {/* ── LESSONS ── */}
        <div className="mgLessonsGroup">
          {middle.map((l, i) => {
            const done   = completedIds.has(l.id)
            // До диагностики уроки «под замком»: замок вместо номера, без блеска
            const locked = !startDoneShown && !unlocked
            const pKey  = priorities?.get(l.id) ?? null
            // Звёзды показываются только на пройденном уроке; 0/нет записи
            // (пройден до появления фичи) — остаётся обычная подпись
            const st = done ? (stars?.get(l.id) ?? 0) : 0
            // Сила памяти — у пройденного урока-слова, чьё слово уже в памяти
            const step = done ? (memory?.get(wordKey(l.title)) ?? null) : null
            return (
              <div
                key={l.id}
                ref={el => { lessonRefs.current[i] = el }}
                className={`mgNode mgNode--lesson${pKey ? ` mgLesson--${pKey}` : ''}${done ? ' mgNode--lesson--done' : ''}${locked ? ' mgNode--locked' : ''}${unlockAnim ? ' mgNode--unlocking' : ''}${justCompleted?.id === l.id && !animHold ? ' mgNode--justDone' : ''}`}
                style={unlockAnim ? { '--unlock-i': i } : undefined}
                onMouseEnter={isAdmin ? () => setHovered(l.id) : undefined}
                onMouseLeave={isAdmin ? () => setHovered(null) : undefined}
                onClick={e => { e.stopPropagation(); handleClick(l.id) }}
              >
                {/* Мелкий порядковый номер — в левом верхнем углу карточки */}
                <div className="mgLessonIdx">{i + 1}</div>
                {/* Кружок — только статус: замок (до диагностики), серый ▶
                    (не пройден) или зелёная галочка (пройден) */}
                <div className={`mgLessonNum${done ? ' mgLessonNum--done' : ''}`}>
                  {locked
                    ? <LockIcon size={14} />
                    : done
                    ? <Check size={13} />
                    : <Play size={11} fill="currentColor" />}
                </div>
                <MgLessonBody
                  title={renaming === l.id ? renameInputEl : l.title}
                  xp={l.lessonXp}
                  hideXp={renaming === l.id}
                  done={done}
                  locked={locked}
                  stars={st}
                  pct={progress.get(l.id) ?? null}
                  pKey={pKey}
                  strength={step}
                  noDeck={!l.hasDeck}
                />
                {btnsFor(l, 'lesson', i)}
              </div>
            )
          })}
        </div>

        {/* ── FINAL ── */}
        <MgFinalNode
          lesson={final_}
          stars={completedIds.has(final_.id) ? (stars?.get(final_.id) ?? 0) : 0}
          finalOpen={finalOpen}
          shine={startDoneShown && !finalOpen}
          onPlay={onPlay}
          xpUnlock={xpUnlock}
          earnedShow={earnedShow}
          xpPct={xpPct}
          renaming={renaming === final_.id}
          renameInput={renameInputEl}
          btns={btnsFor(final_, 'final')}
          nodeRef={finalRef}
          knobRef={knobRef}
          flashRef={flashRef}
          onHover={isAdmin ? setHovered : noop}
          onClick={handleClick}
        />

        <ChainLines
          arcs={arcs}
          middle={middle}
          completedIds={completedIds}
          justCompletedId={justCompleted?.id ?? null}
          startDone={startDone}
          startJustDone={startJustId && !animHold && startReveal}
          startHold={startHold || (startJustId && !startReveal)}
          lineDelayMs={animShort ? FLIGHT_DELAY_MS / 2 : FLIGHT_DELAY_MS}
        />

        {flight && (
          <XpFlight
            paths={flight.paths}
            getTarget={getKnobPoint}
            amount={flight.amount}
            onLaunch={scrollToFinal}
            onArrive={val => setDelivered(d => d + val)}
            onTouch={flashFinal}
            onDone={() => { setFlight(null); onFlightDone?.() }}
          />
        )}

        {lockedHint && (
          <LessonLockedHint
            onClose={() => setLockedHint(false)}
            onUnlock={handleUnlock}
            onDiagnostics={() => { setLockedHint(false); onPlay?.(start.id) }}
          />
        )}

      </div>
    </div>
    </div>
  )
}
