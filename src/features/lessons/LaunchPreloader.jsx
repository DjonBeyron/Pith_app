import { useState, useEffect, useMemo, useRef } from 'react'
import { usePlayerPreload } from '../player/usePlayerPreload.js'
import { pLog } from '../../shared/lib/debug.js'
import { preloadSounds, warmSound, prepareSoundCopies } from '../../shared/lib/sounds.js'
import { unlockSafely } from './launchUnlock.js'
import useLaunchWatchdog from './useLaunchWatchdog.js'
import { traceLaunch } from '../../shared/lib/launchTrace.js'
import useLaunchTrace from './useLaunchTrace.js'
import LaunchMicAsk from './LaunchMicAsk.jsx'
import { confirmMicBeforeStart, confirmMicForDialog } from '../../shared/lib/micAccess.js'
import { useAdmin } from '../../app/AdminContext.jsx'
import ExamIntroDialog from './ExamIntroDialog.jsx'
import LaunchCtaSlot from './LaunchCtaSlot.jsx'
import LaunchDebugPanel from './LaunchDebugPanel.jsx'
import LaunchSkeleton from './LaunchSkeleton.jsx'
import LaunchProgress from './LaunchProgress.jsx'
import LaunchEnergyRow from './LaunchEnergyRow.jsx'
import { isWeakDevice, shouldAutoStart } from './launchHelpers.js'
import useSmoothPct from './useSmoothPct.js'

// Прогрев урока внутри карточки запуска: сценарий уже загружен
// (LessonLaunchCard), здесь — предзагрузка медиа до точки входа (начало урока
// или чекпойнт «Продолжить»), кнопки старта/пересдачи/экзамена и анимация
// списания энергии. Вынесено из LessonLaunchCard.jsx (тот упирался в потолок
// 400 строк).
const WARMUP_TARGET = 5
const NO_NODES = [] // стабильный пустой список: до выбора прогрев не строит очередь
const NO_IDS   = []

export default function LaunchPreloader({
  lessonData, title, info, dissolving, onDissolve, examIntro = false,
  resumeOffer = null, mayResume = false, visible = false, autoStart = false, onRestartProgress, onStart,
}) {
  // title приходит из схемы модуля и уже нарисован скелетоном — берём его, а не
  // lessonData.title: тот может оказаться своей надписью для шапки чата, и
  // заголовок карточки на полпути подменился бы
  const { nodes, files, title: chatTitle, name, teacherName, teacherLogo, teacherLogoCrop, videoAutoSound, lessonXp, pitDialog } = lessonData
  // Через контекст, а не useIsAdmin напрямую: иначе дебаг-панель предзагрузки
  // пережила бы «режим пользователя» (и это был лишний запрос getProfile)
  const { isAdmin } = useAdmin()

  // Энергия и стоимость посчитаны в LessonLaunchCard и уже показаны — здесь
  // только флаг, нужна ли анимация списания при старте
  const { payingCase } = info

  // Weak device → smaller in-memory buffer during lesson (2 past + 2 ahead vs 5 + 3)
  const weak       = isWeakDevice()
  const bufferSize = weak ? 3 : 5

  // Точка входа — начало урока по умолчанию, а если есть чекпойнт (resumeOffer)
  // — точка возобновления: прогрев (usePlayerPreload) целится именно туда,
  // а не всегда в начало (тот же приоритет по nodeIdx, что чинили в
  // самом плеере — см. PROJECT.md, «гейт предзагрузки не открывался до
  // точки возобновления»). Если студент всё же нажмёт «Начать заново» —
  // прогрев для начала урока НЕ был готов заранее, это осознанный компромисс:
  // «Продолжить» — основная, зелёная кнопка, более вероятный выбор
  const resumeEntryNode = resumeOffer?.nodeId ? nodes.find(n => n.id === resumeOffer.nodeId) : null
  // Есть чекпойнт — сперва выбор («Продолжить» / «Начать заново»), и только
  // потом прогрев выбранной точки: раньше карточка грела точку возобновления,
  // и «Начать заново» уходил в урок с неготовыми файлами. До выбора в прогрев
  // не передаём ноды (очередь пуста), после — урок стартует сам, как прогреется
  const [choice, setChoice] = useState(resumeEntryNode ? null : 'start')
  const choosing = !choice
  const entryNode = choice === 'resume' ? resumeEntryNode : null
  const preloadNodes = choosing ? NO_NODES : nodes
  // «Продолжить»: в ленте при старте, кроме точки входа, сразу стоит история
  // (хвост visitedIds без последнего — он и есть точка входа; страницу
  // HISTORY_PAGE из этого списка берёт сам прогрев) — её файлы тоже должны
  // быть готовы ДО старта, иначе строки истории выходили пустыми (чёрные
  // кружки, фото без картинки, голосовые без волны). «Сначала» — без истории
  const historyIds = useMemo(
    () => (choice === 'resume' && resumeOffer ? (resumeOffer.visitedIds ?? []).slice(0, -1) : NO_IDS),
    [choice, resumeOffer],
  )
  // Стабильный список: новый литерал [entryNode] на каждом рендере заново
  // гонял эффект переупорядочивания очереди в usePlayerPreload
  const cardVisible = useMemo(() => (entryNode ? [entryNode] : NO_NODES), [entryNode])
  const { blobMap, readyNodeIds, warmNodeIds, warmupNodeIds, warmupPct, initialized, initializedFor, debugItems, releaseBlobs } = usePlayerPreload(
    preloadNodes, files, cardVisible, { initialLookahead: WARMUP_TARGET, bufferSize, entryNodeId: entryNode?.id ?? null, historyIds }
  )
  // Жест выбора: разблокировка звука и прогретый элемент таблиц — только здесь,
  // в обработчике тапа (iOS); сам старт придёт позже, из эффекта по готовности
  // picked — выбор сделан на карточке с чекпойнтом (автостарт по готовности).
  // Отдельно от resumeEntryNode: «Начать заново» обнуляет чекпойнт у родителя
  // (onRestartProgress → resumeOffer=null), и по нему выбор не отличить
  const [picked, setPicked] = useState(false)
  function pick(next) {
    traceLaunch(`тап: выбор «${next}»`)
    unlockSafely(nodes)
    if (next === 'start') onRestartProgress()
    setPicked(true)
    setChoice(next)
  }

  // Start decoding UI sounds while lesson files are loading — no gesture needed for decode.
  // By the time the user taps "Start", AudioBuffers are ready and AudioContext just needs resume().
  useEffect(() => { preloadSounds() }, [])
  useEffect(() => { if (pitDialog) prepareSoundCopies(['typing-1', 'message-in']) }, [pitDialog]) // копии звуков чата финала — на случай, когда контекста нет (после кафе)

  // Preload teacher logo separately (not part of the node graph)
  const logoBlobRef             = useRef(null) // holds blob URL so cleanup can revoke it
  const [, setLogoBlobUrl] = useState(null) // ре-рендер, когда лого докачалось
  const [logoReady,   setLogoReady]   = useState(!teacherLogo) // no logo → already "ready"

  useEffect(() => {
    // Нет лого → сразу «готово»; осознанный setState в эффекте загрузки
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (!teacherLogo) { setLogoReady(true); return }
    let cancelled = false
    const controller = new AbortController()
    const logoTimer = setTimeout(() => controller.abort(), 5000) // логотип не должен держать кнопку запуска дольше 5 с
    fetch(teacherLogo, { signal: controller.signal })
      .then(r => r.blob())
      .then(blob => {
        if (cancelled) return
        const url = URL.createObjectURL(blob)
        logoBlobRef.current = url
        setLogoBlobUrl(url)
        setLogoReady(true)
      })
      .catch(() => { if (!cancelled) setLogoReady(true) }) // skip logo on error, don't block
      .finally(() => clearTimeout(logoTimer))
    return () => {
      cancelled = true
      clearTimeout(logoTimer)
      controller.abort()
      // revoke only if not yet handed off to the player (releaseLogo clears the ref)
      if (logoBlobRef.current) { URL.revokeObjectURL(logoBlobRef.current); logoBlobRef.current = null }
    }
  }, [teacherLogo])  

  // Готовность — по нодам; бар — по скачанным байтам warmup-файлов (честный и плавный).
  // initialized=false until the hook has built its queue — prevents false "ready" flash.
  // Готова — не «байты пришли», а «прогрета»: постер кружка/видео/стикера
  // снят, мета голосового посчитана (preloadWarm.js). Первая нода показывается
  // без предрисовки — кружок без постера выходил в чат тёмным кругом и лишь
  // потом «оживал». Захват/мета ограничены таймаутами, зависнуть не могут
  const nodeTotal   = warmupNodeIds.length
  const nodeReady   = warmupNodeIds.filter(id => readyNodeIds.has(id) && warmNodeIds.has(id)).length
  // initializedFor === preloadNodes — очередь уже пересобрана под выбранный
  // список (в первом рендере после выбора состояние прогрева ещё от пустой
  // очереди, и «готово» было бы ложным)
  const loaded      = initialized && initializedFor === preloadNodes && logoReady && (nodeReady >= nodeTotal || nodeTotal === 0)
  // Показанный процент — плавный (не быстрее 1 с на всю шкалу, useSmoothPct)
  // и крутится только когда карточка видна (visible), не за каркасом, и не
  // во время выбора «Продолжить / Сначала» (choosing — там спиннер, бар
  // стартует с 0 после выбора). Процент берём только от очереди под текущий
  // список нод: у пустой очереди (до выбора) он 100, и первый рендер после
  // выбора показал бы 99 % от устаревшего значения.
  // Кнопка открывается вместе с ним: «Начать урок» при баре на 40 % — тот
  // же «мгновенный» скачок, только другой стороной
  const livePct = initializedFor === preloadNodes ? warmupPct : 0
  // Сторож: кнопка не открылась за 8 с — в debug-лог снимок «что не готово», через 15 с — открываем принудительно (см. useLaunchWatchdog.js)
  const t0Ref = useRef(Date.now())
  const mark = txt => pLog(`[launch] ${txt} +${Date.now() - t0Ref.current} мс`)
  const reachedRef = useRef(false)
  const nodeLabel = id => { const n = nodes.find(x => x.id === id); return `${n?.type ?? '?'}#${n?.seq ?? '?'}` }
  const blockers = () => ({
    initialized, forNodes: initializedFor === preloadNodes, logoReady, ready: `${nodeReady}/${nodeTotal}`, reached: reachedRef.current,
    notReady: warmupNodeIds.filter(id => !readyNodeIds.has(id)).map(nodeLabel),
    notWarm: warmupNodeIds.filter(id => !warmNodeIds.has(id)).map(nodeLabel),
  })
  const forced = useLaunchWatchdog({ active: !!visible && !choosing && !(loaded && reachedRef.current), snapshot: blockers, mark })
  const { barRef, textRef, reached } = useSmoothPct(choosing ? 0 : loaded || forced ? 100 : Math.min(livePct, 99), visible && !choosing)
  reachedRef.current = reached
  const canStart    = ((loaded && reached) || forced) && !choosing
  const traceState = { visible: !!visible, choosing, choice, picked, ...blockers(), loaded, forced, canStart, dissolving }
  useLaunchTrace(traceState)

  // Выбор сделан и прогрев готов — стартуем сами, второй тап не нужен
  // autoStart (▶ на плашке админа, звук открыт тем тапом — app/playLastLesson.js): то же без тапа «Начать урок». Чекпойнт и интро
  // экзамена остаются решением человека; ждём показа карточки (visible) — к нему чекпойнт уже проверен
  const autoGo = shouldAutoStart({ autoStart, visible, examIntro, hasResume: !!resumeEntryNode })
  const autoStartedRef = useRef(false)
  useEffect(() => {
    if (!(picked || autoGo) || choosing || !canStart || dissolving || autoStartedRef.current) return
    autoStartedRef.current = true
    handleStart(choice === 'resume')
  }, [picked, autoGo, canStart, choosing, choice, dissolving]) // eslint-disable-line react-hooks/exhaustive-deps

  // Стиль обычной кнопки старта — общий для LaunchCtaSlot (mayResume) и для
  // простой <button> (когда «Продолжить» в принципе невозможно)
  const startBtnStyle = {
    padding: '14px 0', borderRadius: 12, border: 'none',
    fontSize: 16, fontWeight: 600, cursor: canStart && !dissolving ? 'pointer' : 'default',
    // До готовности — без подложки, просто серый текст, как «Загрузка...» в
    // каркасе: серая плашка появлялась на полпути и читалась как отдельный
    // этап перед зелёной кнопкой. Ключ 'transparent', не 'none' — иначе
    // transition фона к зелёному не анимируется
    background: canStart ? '#b6fe3b' : 'transparent',
    color: canStart ? '#0d1500' : '#666',
    // До готовности кнопки не видно: загрузку показывает полоса выше (см. LaunchSkeleton)
    opacity: canStart ? 1 : 0,
    transition: 'background 0.3s ease, color 0.3s ease, opacity 0.3s ease',
  }

  // resume=true — жмут «Продолжить» в LaunchCtaSlot: payload несёт точку
  // входа и историю чата выше нее, LessonPlayer.jsx берёт их напрямую и не
  // гоняет свою собственную проверку чекпойнта (см. useLessonResume.js).
  // Выбора режима пересдачи больше нет: ответы только добавляются (PROJECT.md
  // → «Анализ знаний»), пересдача — обычное прохождение
  function handleStart(resume = false) {
    // Preload + unlock in the same gesture context so iOS Safari decodes audio immediately.
    // preloadSounds() creates Audio objects; unlockAudio() does play+pause on them.
    // Both must run here (not in useEffect) — iOS only allows audio decode within a gesture.
    traceLaunch(`handleStart: resume=${resume}, canStart=${canStart}, forced=${forced}`)
    // И прогреваем элемент под автозапуск таблиц (primeAudio) и открываем звук сцен: разрешение Safari даёт конкретному <audio>
    // только в жесте. Каждый шаг в try/catch (launchUnlock.js): исключение больше не обрывает тап «Начать/Продолжить»
    unlockSafely(nodes)
    if (pitDialog) unlockSafely([{ type: 'scene' }]) // финал-диалог: Мия говорит сценой — звук сцен открываем в этом же тапе (нод scene в уроке нет)
    if (pitDialog) { warmSound('typing-1'); warmSound('message-in') } // чат начинается через мгновение: элементы, созданные вне касания, iPhone грузит только с этого тапа
    releaseBlobs()
    // Transfer logo blob ownership to player — clear ref so cleanup won't revoke it
    const logoForPlayer = logoBlobRef.current ?? teacherLogo
    logoBlobRef.current = null
    const payload = {
      nodes, files, blobMap, title: chatTitle, teacherName, teacherLogo: logoForPlayer, teacherLogoCrop, videoAutoSound, lessonXp, pitDialog,
      startNodeId: resume ? resumeOffer.nodeId : null,
      historyIds:  resume ? (resumeOffer.visitedIds ?? []).slice(0, -1) : null,
      resumedXp:   resume ? (resumeOffer.xp ?? 0) : 0,
    }

    // Игра «Повтори за диктором»: микрофон подтверждаем ДО урока — системный запрос (если доступа ещё нет) запускаем прямо в тапе, а урок стартует после ответа (любого:
    // без микрофона игра идёт вручную). Так диалог ОС не вылезает посреди урока
    const micDone = nodes.some(n => n.type === 'rotate_phone') ? confirmMicBeforeStart() : pitDialog ? confirmMicForDialog() : null // финал-диалог тоже говорит в микрофон, но открывает его сама сцена: здесь — только первый в жизни запрос
    // Ошибка старта не должна пропадать молча: пишем в debug-лог
    const start = () => {
      traceLaunch('onStart(payload) вызван')
      try { Promise.resolve(onStart(payload)).then(() => traceLaunch('onStart завершился'), e => traceLaunch(`ОШИБКА старта: ${e?.message ?? e}`)) } catch (e) { traceLaunch(`ОШИБКА старта: ${e?.message ?? e}`) }
    }
    const run = () => (micDone ? micDone.then(start, start) : start())
    if (payingCase) {
      // Платный случай: сперва показываем растворение мигающей ячейки —
      // пользователь видит, что энергия израсходована — и только потом
      // запускаем плеер. Реальное списание всё равно решает сервер (onStart→startLesson)
      onDissolve()
      setTimeout(run, 600)
    } else {
      run()
    }
  }

  return (
    <>
      <h2 style={{ margin: 0, color: '#fff', fontSize: 18, fontWeight: 600 }}>{title || name}</h2>

      {/* До выбора «Продолжить / Сначала» — спиннер, после — бар с процентом
          (LaunchProgress.jsx); высота блока одна и та же */}
      <LaunchProgress choosing={choosing} canStart={canStart} barRef={barRef} textRef={textRef} />

      <LaunchEnergyRow info={info} dissolving={dissolving} />

      {/* Микрофон — только уроку с нодой «переверни телефон» (игра «Повтори за диктором»),
          пока доступа нет. Своим шагом, а не молча в handleStart: системный запрос без
          объяснения получает отказ, а отказ ОС помнит */}
      {nodes.some(n => n.type === 'rotate_phone') && <LaunchMicAsk />}
      {pitDialog && !nodes.some(n => n.type === 'rotate_phone') && <LaunchMicAsk />}


      {/* LaunchCtaSlot — одна и та же вёрстка для «Продолжить» и для обычного
          старта (showSecondRow включает вторую строку/кнопку), поэтому не
          нужно подгонять высоту числом (CTA_MIN_HEIGHT раньше расходился с
          реальным рендером шрифта) — см. LaunchCtaSlot.jsx. mayResume — та
          же синхронная проверка, что ушла в каркас (LaunchSkeleton): пока
          есть шанс на чекпойнт, даже обычная кнопка «Начать урок» держит то
          же место под вторую кнопку, что и каркас до неё — а когда его нет
          (пересдача/уже пройден/гонка), второй кнопки не будет никогда,
          и обычная кнопка не резервирует под неё пустое место */}
      {/* Трасса тапов по зоне кнопок: тап по закрытой кнопке иначе не оставлял следа (display: contents — вёрстку не меняет) */}
      <div style={{ display: 'contents' }} onClickCapture={() => traceLaunch(`тап по зоне кнопки: canStart=${canStart}, picked=${picked}, choosing=${choosing}, forced=${forced}, dissolving=${!!dissolving}`)}>
      {/* Чекпойнт на ноду, которой в уроке уже нет (урок заменили/пересобрали), — не предложение: раньше choice сразу становился 'start', а кнопки «Продолжить/Сначала» оставались серыми и отключёнными — войти в урок было нечем */}
      {resumeEntryNode ? (
        <LaunchCtaSlot
          showSecondRow
          pctLabel={`Дошёл примерно до ${Math.round(resumeOffer.pct ?? 0)}%`}
          pct={Math.round(resumeOffer.pct ?? 0)}
          primaryClassName="resumeLessonBtnPrimary"
          // Тот же принцип, что у startBtnStyle: до готовности — серый текст без
          // зелёной плашки (раньше зелёная на 50% — та же «плашка до кнопки»)
          primaryStyle={choosing ? undefined : { background: 'transparent', color: '#666', cursor: 'default', opacity: 0 }}
          primaryLabel={choosing ? 'Продолжить' : 'Загрузка...'}
          primaryDisabled={!choosing}
          ghostDisabled={!choosing}
          onPrimary={() => pick('resume')}
          onGhost={() => pick('start')}
        />
      ) : examIntro ? (
        <ExamIntroDialog dialog={!!pitDialog} canStart={canStart} onStart={() => handleStart()} />
      ) : mayResume ? (
        <LaunchCtaSlot
          // pctLabel — см. LaunchSkeleton.jsx: пустая строка в скрытом <span>
          // даёт высоту 0, а не высоту строки текста, и блок оказывается на
          // ~17px ниже, чем у showSecondRow — та самая «растяжка» на глаз
          pctLabel="Загрузка..."
          primaryLabel={canStart ? '▶ Начать урок' : 'Загрузка...'}
          primaryDisabled={!canStart || dissolving || autoGo}
          primaryStyle={startBtnStyle}
          onPrimary={() => handleStart()}
        />
      ) : (
        <button onClick={() => handleStart()} disabled={!canStart || dissolving || picked || autoGo} style={startBtnStyle}>
          {canStart && !picked && !autoGo ? '▶ Начать урок' : 'Загрузка...'}
        </button>
      )}
      </div>

      {/* Админская отладка — ПОД кнопкой и свёрнута: раньше длинный список файлов выталкивал кнопку запуска за экран. Строка в заголовке всегда видна */}
      {isAdmin && (
        <details style={{ fontSize: 11, color: '#888' }}>
          <summary style={{ cursor: 'pointer', color: canStart ? '#b6fe3b' : '#ffb74d' }}>
            Отладка загрузки · canStart={String(canStart)} · файлы {traceState.ready}
          </summary>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginTop: 8 }}>
            <LaunchDebugPanel
              weak={weak}
              bufferSize={bufferSize}
              warmupNodeIds={warmupNodeIds}
              files={files}
              debugItems={debugItems}
              launchState={traceState}
            />
          </div>
        </details>
      )}
    </>
  )
}
