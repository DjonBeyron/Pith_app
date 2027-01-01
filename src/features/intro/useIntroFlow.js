import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { beginIntroSession, introOffered, introDeclined, introPlaying, introAborted, introPlayed, introDone, introPatchResult } from '../../shared/api/introApi.js'
import { readIntro } from '../../shared/lib/intro/introState.js'
import { getCompletedLessons } from '../../shared/lib/completedLessons.js'
import { markMemoryStorySeen } from '../learn/memoryStoryFlag.js'
import { blessStoryVoice } from '../learn/memoryStoryVoice.js'
import { loadStoryVoice } from './introStoryVoice.js'
import { flowView, feedView, feedHeld, isExisting, needsReady, storyOf, READY_WAIT_MS, SEED_WAIT_MS, STORY_DELAY_MS } from './introFlow.js'
import { seedMistakes, seedWithin } from './introSeed.js'
import { onRequestIntro, trackIntro } from './introEvents.js'
import { syncIntroLevel } from './introLevel.js'
import { syncIntroXp } from './introXpSync.js'
import { grantedXp } from '../../shared/lib/intro/introXp.js'
import { onlyOwnMistakes, resultLines } from '../../shared/lib/intro/introTexts.js'

// Знакомство в оболочке (ShellV2): один хук ведёт весь сценарий — слайд-приглашение Пита в ленте (после трёх просмотренных
// слайдов, feed/useIntroFeed.js), игра, вкладка «Моя память» с рассказом Пита, тихий режим первых слайдов. Решения — чистые функции introFlow.js; здесь только загрузка, запись и переходы.
//   userId — вошедший (смена — вход/выход: состояние гостя сводится с профилем, introApi); view — learn.view (null — грузится; viewError — не загрузилась);
//   tab / setTab — вкладка оболочки; hold — сейчас не время звать (стартовая заставка, окно серии, слой урока);
//   admin — настоящий админ вне режима «новенький»: ему знакомство само не предлагается (запуск — вручную или «новеньким»).
// Отдаёт:
//   feed — пропсы ленты (FeedTab intro): { warm — тихий режим первых слайдов, slide — слайд Пита, plate — плашка «Пит ждёт» };
//   navLocked — нижняя панель заблокирована (идёт рассказ);
//   memoryForce — вкладка «Память» видна, даже если слов нет; memoryPop — она только что появилась (анимация появления);
//   learn — пропсы вкладки: { story, onStoryDone, done }; host — пропсы слоя приглашения и игры (IntroHost.jsx).
// Проверку «игра собирается» (introReady тянет слова модулей и код плана игры) грузим отдельным куском и только новичку.
const loadReady = () => import('../pitrace/intro/introReady.js').then(m => m.introReady())
const VOICE_WAIT_MS = 1500 // столько рассказ ждёт адреса озвучки (обычно они уже в кэше после игры); дольше — идёт текстом
const expire = (p, ms, value) => Promise.race([p, new Promise(r => setTimeout(() => r(value), ms))])

export function useIntroFlow({ userId = null, view = null, viewError = false, tab, setTab, hold = false, admin = false, deps = {} }) {
  const askReady = deps.loadReady ?? loadReady // подмена для стенда (_stand/race/intro.html?flow=1)
  const [state, setState] = useState(null)
  const [ready, setReady] = useState(null)
  const [now, setNow] = useState(() => Date.now())
  const [overlay, setOverlay] = useState(null)  // null | 'invite' | 'manual' — слой игры открыт
  const [later, setLater] = useState(false)     // в этой сессии Питу уже ответили «позже» (кнопкой, пролистав слайд или бросив игру): слайд остаётся и объясняет, что можно вернуться
  const [back, setBack] = useState(false)       // окно «игра не закончена — вернуться можно» после досрочного выхода
  const [story, setStory] = useState(null)      // рассказ во вкладке: { lines, says, cta, voice }
  const [toStory, setToStory] = useState(false) // игра сыграна: идём во вкладку (рассказ ждёт записи слов)
  const [result, setResult] = useState(null)    // игра сыграна, окно итога открыто: итог игры (во вкладку ведёт только «Далее»)
  const [pop, setPop] = useState(false)
  const seed = useRef(null)                     // запись слов-ошибок этой игры (обещание)
  const shown = useRef(false)                   // приглашение этой сессии уже отмечено показанным

  // Начало сессии и вход/выход: состояние с устройства, сведённое с профилем
  useEffect(() => {
    let live = true
    beginIntroSession().then(s => { if (live) { setState(s); setNow(Date.now()) } })
    return () => { live = false }
  }, [userId])

  // Уровень из игры — в профиль уровня, один раз (introLevel.js): сразу после игры, при открытии с несведённым итогом, после входа гостя
  useEffect(() => {
    if (!state?.result) return
    syncIntroLevel(userId).then(s => { if (s) setState(s) })
    syncIntroXp(userId).then(s => { if (s) setState(s) }) // XP со счётчика игры — в профиль, один раз (introXpSync.js); гостю — когда войдёт
  }, [state, userId])

  const completed = useMemo(() => getCompletedLessons().size, [view]) // eslint-disable-line react-hooks/exhaustive-deps -- перечитываем вместе с памятью
  const existing = isExisting(view, completed, viewError)
  const want = needsReady({ state, existing, admin })
  useEffect(() => {
    if (!want || ready) return undefined
    let live = true
    expire(askReady().catch(() => ({ ok: false, why: 'offline' })), READY_WAIT_MS, { ok: false, why: 'offline' }).then(r => { if (live) setReady(r) })
    return () => { live = false }
  }, [want, ready, askReady])

  const flow = useMemo(() => flowView({ state, ready, existing, admin, now, completed }), [state, ready, existing, admin, now, completed])
  const busy = !!overlay || toStory || !!story || !!result
  const again = flow.again

  // Слайд Пита встал на экран — отметить показ (один раз за сессию)
  const offered = useCallback(() => {
    if (shown.current) return
    shown.current = true
    trackIntro('offered', { again })
    introOffered().then(setState)
  }, [again])

  // «Позже»: how — 'later' (кнопка «Не сейчас»), 'passed' (пролистал слайд), 'aborted' (вышел из игры досрочно)
  const decline = useCallback((how = 'later') => {
    setLater(true)
    trackIntro('declined', { again, how })
    introDeclined().then(s => { setState(s); setNow(Date.now()) })
  }, [again])

  // Рассказ: слова-ошибки уже пишутся (seed) — ждём недолго и собираем текст по фактически положенным
  const openStory = useCallback(outcome => {
    setOverlay(null)
    setResult(null)
    setToStory(true)
    setPop(true)
    setTab('learn')
    setState(readIntro())
    const already = Array.isArray(outcome?.seeded)
    const job = already ? Promise.resolve({ words: outcome.seeded, total: outcome.mistakes?.length ?? 0, failed: 0 }) : (seed.current ?? seedMistakes(outcome))
    // Рассказ выезжает не сразу: сначала человек видит, как на панели появилась вкладка «Память» (шторка рассказа панель закрывает)
    Promise.all([seedWithin(job, SEED_WAIT_MS, outcome?.mistakes?.length ?? 0), new Promise(r => setTimeout(r, STORY_DELAY_MS))]).then(async ([r]) => {
      const ownOnly = onlyOwnMistakes(outcome?.mistakes) // все ошибки — в своих словах лесенки: класть нечего, и это не «запись не удалась»
      const made = storyOf({ seeded: r.words, total: r.total, ownOnly })
      // Голос — по репликам каталога «Знакомство» (Админ → «Голос»); не озвучено или нет сети — строка идёт текстом
      setStory({ ...made, voice: await expire(loadStoryVoice(made.says), VOICE_WAIT_MS, []) })
      if (!already && !r.late && (r.words.length || r.total === 0 || ownOnly)) introPatchResult({ seeded: r.words, seededAt: Date.now() }).then(setState)
    })
  }, [setTab])

  // Игра сыграна в прошлый раз, рассказ не досмотрен — сразу во вкладку, рассказ с начала
  useEffect(() => {
    if (flow.story && !busy && !hold) openStory(state.result) // eslint-disable-line react-hooks/set-state-in-effect -- продолжение сценария после перезапуска приложения
  }, [flow.story, busy, hold, openStory, state])

  const finishStory = useCallback(() => {
    markMemoryStorySeen() // обычный рассказ о «Памяти» этому человеку уже не нужен
    trackIntro('done')
    setStory(null)
    setToStory(false)
    seed.current = null
    introDone().then(setState)
    setState(readIntro()) // на устройстве шаг уже «пройдено» (запись синхронная) — рассказ не откроется второй раз
    setTab('feed')
  }, [setTab])

  // Знакомство пройдено (в том числе на другом устройстве) — обычный рассказ о «Памяти» не показываем
  useEffect(() => { if (flow.done) markMemoryStorySeen() }, [flow.done])
  // Запуск вручную (настройки): лента и слой игры
  useEffect(() => onRequestIntro(() => {
    const s = readIntro()
    if (s.step === 'played' || s.step === 'done') return
    setTab('feed')
    setOverlay('manual')
  }), [setTab])

  const manual = overlay === 'manual'
  const api = useMemo(() => ({
    introPlaying: () => { trackIntro('started', { manual }); return introPlaying() },
    introAborted: () => { trackIntro('aborted', { manual }); return introAborted() },
    // Счёт игры известен (Пит ещё говорит итоговую реплику) — слова-ошибки пишутся в память сразу, к рассказу они уже там
    introPlayed: outcome => {
      seed.current = seedMistakes(outcome)
      trackIntro('played', { manual, mode: outcome?.mode ?? '', words: outcome?.words?.length ?? 0, mistakes: outcome?.mistakes?.length ?? 0 })
      return introPlayed(outcome)
    },
  }), [manual])

  const showResult = useCallback(outcome => { setResult(r => r ?? outcome); setState(readIntro()) }, [])
  const play = useCallback(() => { blessStoryVoice(); setBack(false); setOverlay('invite') }, []) // нажатие «Играем» заодно открывает звук реплик оболочки (окно итога, проводник в «Моей памяти»)
  const fv = feedView({ flow, state, existing, later })
  const feed = {
    warm: fv.warm,
    slide: fv.slide ? { variant: fv.slide, onShown: offered, onPlay: play, onLater: () => decline('later'), onPassed: () => decline('passed') } : null,
    plate: fv.plate && tab === 'feed' && !back && !busy && !hold ? { onPlay: play } : null,
  }
  const host = {
    overlay: !!overlay, ready: ready?.ok ? ready : null, api,
    // Пит договорил итоговую реплику: НЕ уводим сами — поверх игры встаёт окно итога с кнопкой «Далее». Итог уже записан (api.introPlayed),
    // а setState поднимает запись уровня и XP (эффект выше) — от кнопки они не зависят
    onSaid: showResult, onDone: showResult,
    result: result ? { lines: resultLines(result), xp: grantedXp(state) } : null, onResultNext: () => { blessStoryVoice(); openStory(result) }, // нажатие открывает звук рассказа (iPhone)
    // Слой игры закрыт без итога: бросил посреди (или после «Начать») — это «позже», и Пит объясняет, что можно вернуться; крестик до «Начать» — просто назад к слайду
    onClose: ({ started = false, aborted = false } = {}) => {
      setOverlay(null)
      setState(readIntro())
      if (started || aborted) { decline('aborted'); blessStoryVoice(); setBack(true) }
    },
    back: back && !busy && !hold, onBackPlay: play, onBackClose: () => setBack(false),
  }
  const inStory = toStory || !!story
  const navLocked = inStory || !!result
  return {
    feed, lock: fv.warm && !navLocked, navLocked, manual: flow.manual,
    feedHold: feedHeld({ overlay: !!overlay, result: !!result, inStory }), // лента под игрой, окном итога и рассказом спит (ShellV2: FeedTab visible)
    memoryForce: inStory || (flow.story && !result) || flow.done, memoryPop: pop,
    learn: { story, onStoryDone: finishStory, done: flow.done || inStory, xp: grantedXp(state) }, // done — обычный рассказ о «Памяти» не нужен (и пока идёт проводник)
    host,
  }
}
