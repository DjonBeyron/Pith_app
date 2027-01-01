import { useState, useEffect, lazy, Suspense } from 'react'
import { getCachedProfile, subscribeProfile } from '../../shared/api/profileCache.js'
import { useLessonNav } from '../../app/LessonNavContext.jsx'
import { localToday } from '../review/reviewDecks.js'
import { onLearnHome } from '../../shared/lib/learnHomeEvent.js'
import { listWordAudio } from '../../shared/lib/wordAudio/wordAudioApi.js'
import { debugStepWord, debugDueToday } from '../../shared/api/memoryDebugApi.js'
import { flushGameStageQueue } from '../../shared/api/gameStageQueue.js'
import { findLadderWord } from './memoryLadder.js'
import { unlockReviewAudio, loadReviewScreen, prefetchReviewScreen } from '../review/reviewLaunch.js'
import { startOfReview } from '../review/reviewLevel.js'
import ReviewLaunching from '../review/ReviewLaunching.jsx'
import LearnMainAction from './LearnMainAction.jsx'
import RevisitCard from './revisit/RevisitCard.jsx'
import MemoryLadder from './MemoryLadder.jsx'
import LearnPattern from './LearnPattern.jsx'
import MemoryLevelPage from './MemoryLevelPage.jsx'
import MemoryPhrases from './MemoryPhrases.jsx'
import MemoryPhrasesSheet from './MemoryPhrasesSheet.jsx'
import MemoryPhraseCard from './MemoryPhraseCard.jsx'
import MemoryWordCard from './MemoryWordCard.jsx'
import LearnWordSheet from './LearnWordSheet.jsx'
import MemoryStory from './MemoryStory.jsx'
import RemindAskSheet from './RemindAskSheet.jsx'
import { askRemindOnce } from './remindAskOnce.js'
import ProPaywall from '../pro/ProPaywall.jsx'

const ReviewScreen = lazy(loadReviewScreen)
const MemoryGuide = lazy(() => import('./guide/MemoryGuide.jsx'))
const TimelineOpenButton = lazy(() => import('../timeline/TimelineOpenButton.jsx')) // таймлайн игры «Встряхни память» — только админу, отдельным куском

// Вкладка «Моя память» — отвечает на вопрос «что я помню?» (PROJECT.md →
// «Вкладки»). Главный экран — шапка с главным действием и лестница памяти
// (MemoryLadder): новые → знакомые → усвоенные → постоянная память. Со ступени
// и с пятиугольника — страница уровней с четырьмя вкладками (page = 1..4).
// Данные — useLearnData (живёт в ShellV2: по ним же точка на вкладке).
// Гость видит свою локальную память и подводку к входу. Настроек здесь нет:
// минуты в день, «Отпуск» и итоги недели — в шестерёнке профиля (MemorySettings)
export default function LearnTab({ learn, visible, isLoggedIn, onRequireAuth, intro = null }) { // intro — знакомство (features/intro/useIntroFlow): { story, onStoryDone, done }
  const { view, error, reload } = learn
  const [review, setReview] = useState(null) // null | { focus: string[] | null, start: { word, level } | null }
  const [page, setPage] = useState(null)     // null (главный экран) | 1..4 (страница уровней; 4 — постоянная память)
  const [sheet, setSheet] = useState(null)   // { word, perm }
  const [phrases, setPhrases] = useState(null) // null | 'all' (окно «Все фразы») | фраза из view.phraseList (её карточка)
  const [startedAll, setStartedAll] = useState(false) // окно «Все начатые» (начатые, но не пройденные на 100% фразы)
  const [showPro, setShowPro] = useState(false)
  const [askRemind, setAskRemind] = useState(false) // шторка «Когда удобно учиться?» после рассказа Пита
  const [stepBusy, setStepBusy] = useState(false)
  const [wordCard, setWordCard] = useState(null) // { word, phrase } — карточка слова (справка) из карточки фразы
  const [profile, setProfile] = useState(getCachedProfile)
  const { openRef } = useLessonNav()
  const today = localToday()

  useEffect(() => subscribeProfile(setProfile), [])
  // Библиотека озвучки слов — заранее (кэш на сессию): значки ▶ в списке «Все слова» готовы сразу
  useEffect(() => { listWordAudio() }, [])
  // Тап по значку «Память» в нижней панели, когда вкладка уже открыта — из
  // списка слов назад на главный экран
  useEffect(() => onLearnHome(() => setPage(null)), [])
  // Чанк экрана повторения качаем заранее — тап по «Повторить» не ждёт сеть
  useEffect(() => { if (visible) prefetchReviewScreen() }, [visible])
  // Вернулись на вкладку — тихо обновить (урок мог добавить слово); этапы игры «Встряхни память», не ушедшие без сети, досылаются (успех сам шлёт «память изменилась»)
  useEffect(() => { if (visible) { flushGameStageQueue(); reload() } }, [visible, reload])

  const isPro = !!(profile?.has_subscription || profile?.is_admin)
  const isAdmin = !!profile?.is_admin
  const openWord = (word, perm = false) => setSheet({ word, perm })
  // Повторение открывается тапом — в нём же разрешаем звук (iOS: только из жеста)
  const openReview = focus => { unlockReviewAudio(); setReview({ focus, start: startOfReview(view, focus) }) }
  // Начатая фраза: тап открывает схему её модуля — продолжить с места, где остановился
  const openStarted = p => openRef({ isModule: true, targetId: p.id, targetTitle: p.title }, null)
  const ladder = view?.ladder
  // Нет ни выученных, ни начатых фраз — раздела под пятиугольником нет: экран кончается пятиугольником, и при полном скролле
  // он оказывался у самой нижней панели, под затемнением. Запас снизу (learn.css) поднимает его выше
  const bare = !!view && !page && !view.phraseList.length && !view.startedPhrases.length
  // Окно слова показывает свежие данные: после тест-шага админа слово могло перейти на другую ступень
  const live = sheet && ladder ? findLadderWord(ladder, sheet.word.word) : null
  const sheetWord = live ? { ...sheet.word, ...live.word } : sheet?.word
  const sheetPerm = live ? live.perm : sheet?.perm
  // Тест админа: «Повторил → следующий уровень» / «Сбросить слово» (memory_debug_step) / «К повтору сегодня» (memory_debug_today:
  // срок на сегодня и свободный бюджет дня — без него слово не попало бы в сегодняшнее повторение)
  async function stepWord(action) {
    setStepBusy(true)
    const r = action === 'today' ? await debugDueToday([sheet.word.word]) : await debugStepWord(sheet.word.word, action)
    if (r?.ok) await reload()
    setStepBusy(false)
  }

  return (
    <div className="lrRoot">
      <LearnPattern view={view} ladder={ladder} />
      {/* Надпись стоит на месте: под ней и под худом (уровень · билеты · энергия) уезжает всё, что листаем */}
      {!page && <div className="lrTop"><h1 className="lrTitle">Моя память</h1></div>}
      <div className={`lrScreen${bare ? ' lrScreen--bare' : ''}${page ? '' : ' lrScreen--titled'}`}>
        {page && ladder && (
          <MemoryLevelPage ladder={ladder} level={page} onLevel={setPage} onWord={openWord} onBack={() => setPage(null)} />
        )}
        {!view && !error && <p className="lrNote">Загрузка…</p>}
        {error && !page && <p className="lrNote" role="alert" data-testid="learn-load-error">{view ? 'Не удалось обновить память — на экране прежние данные.' : 'Не удалось загрузить память. Проверь сеть.'} <button className="lrLink" onClick={reload}>Повторить</button></p>}
        {view && !page && (
          <>
            <MemoryLadder ladder={ladder} sleeping={view.sleeping} onOpen={setPage} onWord={openWord}>
              <LearnMainAction view={view} onStart={() => openReview(null)} onChanged={reload} isAdmin={isAdmin} />
            </MemoryLadder>
            <RevisitCard on={visible} onChanged={reload} />
            <MemoryPhrases list={view.phraseList} started={view.startedPhrases} today={today} onOpen={setPhrases} onAll={() => setPhrases('all')}
              onOpenStarted={openStarted} onAllStarted={() => setStartedAll(true)} />
            {isAdmin && <Suspense fallback={null}><TimelineOpenButton /></Suspense>}
            {!isLoggedIn && (
              <div className="lrGuestLead">
                <p className="lrMainSub">Войди — память слов сохранится, и завтра напомним повторить. Сейчас она живёт только в этом браузере</p>
                <button className="lrBtn lrBtnMain" onClick={onRequireAuth}>Войти</button>
              </div>
            )}
          </>
        )}
        {sheet && (
          <LearnWordSheet
            word={sheetWord}
            view={view}
            perm={sheetPerm}
            isPro={isPro}
            isAdmin={isAdmin}
            stepBusy={stepBusy}
            onStep={stepWord}
            onLesson={() => { setSheet(null); openRef({ isModule: false, targetId: sheetWord.lessonId }, null) }}
            onReview={() => { setSheet(null); openReview([sheetWord.word]) }}
            onWantPro={() => { setSheet(null); setShowPro(true) }}
            onClose={() => setSheet(null)}
          />
        )}
        {phrases === 'all' && (
          <MemoryPhrasesSheet list={view.phraseList} today={today} onOpen={setPhrases} onClose={() => setPhrases(null)} />
        )}
        {startedAll && (
          <MemoryPhrasesSheet list={view.startedPhrases} started onOpen={p => { setStartedAll(false); openStarted(p) }} onClose={() => setStartedAll(false)} />
        )}
        {phrases && phrases !== 'all' && (
          <MemoryPhraseCard p={phrases} today={today} onClose={() => setPhrases(null)}
            onWord={w => setWordCard({ word: w, phrase: phrases.title })}
            onOpenModule={() => { const id = phrases.id, title = phrases.title; setPhrases(null); openRef({ isModule: true, targetId: id, targetTitle: title }, null) }} />
        )}
        {wordCard && (
          <MemoryWordCard
            word={findLadderWord(ladder, wordCard.word.word)?.word ? { ...wordCard.word, ...findLadderWord(ladder, wordCard.word.word).word } : wordCard.word}
            phrase={wordCard.phrase}
            perm={!!findLadderWord(ladder, wordCard.word.word)?.perm}
            today={today}
            onLesson={() => { const id = wordCard.word.lessonId; setWordCard(null); openRef({ isModule: false, targetId: id }, null) }}
            onReady={() => setPhrases(null)}
            onFallback={() => { const w = wordCard.word; setWordCard(null); setPhrases(null); openWord(w) }}
            onClose={() => setWordCard(null)}
          />
        )}
        {review && (
          <Suspense fallback={<ReviewLaunching level={review.start?.level} />}>
            <ReviewScreen focusWords={review.focus} phrase={review.focus ? null : view?.today.phrase} start={review.start}
              onFinished={reload} onClose={() => { setReview(null); reload() }}
              onRequireAuth={() => { setReview(null); onRequireAuth() }} />
          </Suspense>
        )}
        {showPro && <ProPaywall onClose={() => setShowPro(false)} />}
        <MemoryStory open={visible} skip={!!intro?.done || !!intro?.story} onDone={() => askRemindOnce(() => setAskRemind(true))} />
        {/* Рассказ после первой игры ведёт Пит-проводник: летает по вкладке и показывает её места (отдельный кусок — нужен только новичку) */}
        {intro?.story && visible && <Suspense fallback={null}><MemoryGuide story={intro.story} ready={!!view} xp={intro.xp ?? 0} onDone={intro.onStoryDone} /></Suspense>}
        {askRemind && <RemindAskSheet onClose={() => setAskRemind(false)} />}
      </div>
      {/* Затемнение снизу — как у схемы модуля (moduleGraphEdge--bottom): то, что
          уходит под нижнюю панель, плавно темнеет, а не режется ровной линией */}
      <div className="lrEdgeBottom" aria-hidden="true" />
    </div>
  )
}
