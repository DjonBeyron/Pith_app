import { useEffect, useMemo, useState } from 'react'
import { displayDifficulty } from '../../shared/api/difficultyApi.js'
import CurriculumView from '../lessons/CurriculumView.jsx'
import FeedSlide from './scene/sandbox/FeedSlideEntry.jsx' // обычный слайд или слайд-песочница админа (по mod.isSandbox)
import FeedSwiper from './FeedSwiper.jsx'
import MyLessons from './MyLessons.jsx'
import DebugPanel from './DebugPanel.jsx'
import FeedTabsHeader from './FeedTabsHeader.jsx'
import FeedSearchPanel from './FeedSearchPanel.jsx'
import { useAuth } from '../../shared/lib/useAuth.js'
import { useAdmin } from '../../app/AdminContext.jsx'
import { useLessonNav } from '../../app/LessonNavContext.jsx'
import { useFeedSound } from './useFeedSound.js'
import { useFeedSocial } from './useFeedSocial.js'
import { useFeedModules } from './useFeedModules.js'
import { useBookmarkedLessons } from './useBookmarkedLessons.js'
import { useFeedFilter } from './useFeedFilter.js'
import { useFeedSplash } from './useFeedSplash.js'
import { useSlowMotionHint } from './useSlowMotionHint.js'
import { useRubHint } from './useRubHint.js'
import { useBehaviorHints } from './hints/useBehaviorHints.js'
import { useFeedTracking } from './useFeedTracking.js'
import { track } from '../../shared/lib/analytics/track.js'
import { buildFeedInfo } from './feedDebugInfo.js'
import { moduleOf } from './feedCircle.js'
import { onLessonsHome } from '../../shared/lib/lessonsHomeEvent.js'
import { onOpenModule } from '../../shared/lib/openModuleEvent.js'
import { useFeedKnowledge } from './useFeedKnowledge.js'
import { useFeedRecall } from './useFeedRecall.js'
import { useFeedCatch } from './catch/useFeedCatch.js'
import { useFeedPosts } from '../posts/useFeedPosts.js' // посты между роликами (features/posts)
import { onFeedJump } from './catch/catchForce.js'
import FeedEmptyState from './FeedEmptyState.jsx'
import GuestSaveHint from './GuestSaveHint.jsx' // строка Пита гостю после первого лайка (B7)
import FeedGames from './games/FeedGames.jsx' // игры ленты (выбери слово, дополни реплику, картинка): предложение Пита → шторка (B4–B5)

// Лента видео: вертикальный Swiper по модулям из curricula (FeedSwiper.jsx),
// бесконечная по кругу — список повторяется циклами, у края запаса лента
// незаметно переносится в середину (контент идентичен — скачка не видно).
// learnView — данные «Моего обучения»: по памяти слов лента подсвечивает
// знакомое, ставит метки и выбирает порядок рекомендаций (feedKnowledge.js),
// слово фразы со сроком «сегодня» дышит и по тапу проверяется прямо в переводе по словам
// (useFeedRecall); «Ловля слов» — напечатать расслышанные слова фразы (catch/useFeedCatch); onLearnChanged — после ответа; introLock — замок знакомства
// (features/intro): новичок ещё не ответил Питу на приглашение в первую игру — ролики листаются, но входов в модули, проверок слов, «Ловли», игр и подсказок нет
export default function FeedTab({ visible = true, onOpenCanvas, onRequireAuth, learnView = null, onLearnChanged, introLock = false }) {
  const [view, setView] = useState('feed') // feed | mine
  const [openModule, setOpenModule] = useState(null) // открытый модуль (схема Старт → уроки → Финал) поверх ленты
  const [showDebug, setShowDebug] = useState(false)
  const [showSearch, setShowSearch] = useState(false)
  // Авторизация из локальной сессии — мгновенно, не ждём fetchFeedSocial (иначе тап по лайку улетал в форму входа)
  const { user, loading: authLoading } = useAuth()
  const { isAdmin } = useAdmin()
  // Урок-закладка из «Мои уроки» открывается тем же оверлеем, что и lesson_ref (fromLessonId=null: паузить нечего)
  const { openRef } = useLessonNav()

  const { soundOn, soundReady, soundEverOn, soundGestureRef, handleSoundOn, handleSoundOff, handleSoundBlocked } = useFeedSound()
  const {
    reactions, diffVotes, startedIds, social, refreshStarted, toggle, voteDifficulty,
  } = useFeedSocial({ visible, view, user, authLoading, onRequireAuth })

  // Повторное нажатие на вкладку «Уроки» внизу = «назад» из схемы модуля
  // (открытой из «Рекомендаций» или «Моих уроков»). Слушаем, только пока
  // схема открыта
  useEffect(() => {
    if (!openModule) return
    return onLessonsHome(() => { setOpenModule(null); refreshStarted() })
  }, [openModule, refreshStarted])
  // Просьба открыть модуль извне (мостик из итога повторения) — openModuleEvent.js
  useEffect(() => onOpenModule(m => { if (m?.id && !introLock) setOpenModule(m) }), [introLock])
  // Поворот к фразе извне (pithy:feed-jump): вернуться из «Моих уроков» в «Рекомендации», закрыть схему модуля
  useEffect(() => onFeedJump(() => { setView('feed'); setOpenModule(null) }), [])
  const { rank, knowledgeOf } = useFeedKnowledge(learnView)
  const { modules, error, feedModules: circleModules, len: circleLen, pinnedId, jumpTo } = useFeedModules(startedIds, visible, rank)
  const recall = useFeedRecall(learnView, modules)
  const catchFeed = useFeedCatch() // «Ловля слов» (catch/): лимиты и блокировка свайпа, пока открыта панель набора
  // Уроки-закладки грузятся здесь же, рядом с модулями, а не при открытии
  // «Моих уроков»: иначе их запрос стартовал на секунды позже и строка
  // появлялась после модулей (особенно заметно на телефоне)
  const bookmarkedLessons = useBookmarkedLessons(visible)
  const { selected: diffSelected, toggle: toggleDiff, reset: resetDiffFilter, active: filterActive, passesFeed, passesMine } = useFeedFilter()

  // Позиция модуля в общем списке — стабильная опора для детерминированного
  // подмешивания серых фраз (~1 из 6) в useFeedFilter.passesFeed
  const overallIdx = useMemo(() => {
    const map = new Map()
    ;(modules ?? []).forEach((m, i) => map.set(m.id, i))
    return map
  }, [modules])

  // Фильтр сложности применяется ДО виртуализатора: сужает саму ленту. Закреплённая фраза (deep-link/поворот из поиска) видна
  // всегда — фильтр её не прячет. Посты (features/posts) встают между роликами уже готового списка, мимо ранжирования и фильтра
  const videoModules = useMemo(
    () => circleModules.filter(m => m.id === pinnedId || m.isSandbox || passesFeed(m, overallIdx.get(m.id) ?? 0)),
    [circleModules, pinnedId, passesFeed, overallIdx],
  )
  const feedModules = useFeedPosts(videoModules, visible)
  const len = feedModules.length
  // Лента реально на экране: вкладка оболочки открыта И выбраны «Рекомендации». Скрытой ленте FeedSwiper выключает жесты, колесо и клавиатуру
  const feedActive = visible && view === 'feed'
  // Индекс активного слайда круга. Живёт здесь, а не в FeedSwiper: экран
  // модуля («Изучить фразу») размонтирует ленту, и по возвращении она должна
  // встать туда же, где была, а не на начало круга
  const [activeIdx, setActiveIdx] = useState(-1)

  useFeedSplash(modules, len, feedModules)
  // Обучающие подсказки — только в «Рекомендациях» (тут живёт activeIdx): «зажми — замедли» (3-е видео), «потри фразу» (5 фраз)
  const { showHint: showSlowHint, markSeenNow: markSlowHintSeen } = useSlowMotionHint(activeIdx, soundReady)
  // Вторая подсказка — «потри фразу, чтобы появился перевод»: после пяти открытых фраз (useRubHint.js)
  const { showHint: showRubHint, markSeenNow: markRubHintSeen, noteOpened: noteRubOpened } = useRubHint(activeIdx)
  useBehaviorHints(feedActive && !openModule && !introLock ? activeIdx : -1, soundReady, handleSoundOn) // по поведению через шторку Пита (B2)
  // Аналитика: сколько видео фразы было на экране (feed_view)
  useFeedTracking(feedActive && !openModule && len > 0 && activeIdx >= 0 ? feedModules[moduleOf(activeIdx, len)] : null)

  function jumpToModule(id) {
    jumpTo(id)
    setView('feed')
    setShowSearch(false)
  }

  // «Изучить фразу» → готовый экран модуля (схема, карточка прогрева, плеер)
  if (openModule && !introLock) {
    return (
      <div className="feedModuleScreen">
        <CurriculumView
          curriculumId={openModule.id}
          curriculumTitle={openModule.title}
          onBack={() => { setOpenModule(null); refreshStarted() }}
          onOpenCanvas={onOpenCanvas}
        />
      </div>
    )
  }

  function feedInfo() {
    return buildFeedInfo({ view, len, activeIdx, startedIds, modules, visible, soundOn, soundGestureRef })
  }

  function renderSlide(m, i, rel) {
    return (
      <FeedSlide
        module={m}
        slideKey={i}
        active={rel === 0}
        near={Math.abs(rel) <= 1} ahead={rel === 1}
        tabVisible={feedActive} introLock={introLock}
        gradIdx={moduleOf(i, len) % 4}
        reaction={reactions[m.id]}
        likeCount={social?.likeCount?.[m.id] ?? 0}
        saveCount={m.saveCount}
        repostCount={m.repostCount}
        difficulty={displayDifficulty(m, diffVotes[m.id])}
        myDifficulty={diffVotes[m.id]}
        onVoteDifficulty={v => voteDifficulty(m.id, v)}
        soundOn={soundReady}
        soundEverOn={soundEverOn}
        onSoundOn={handleSoundOn}
        onSoundOff={handleSoundOff}
        onSoundBlocked={handleSoundBlocked}
        showSlowHint={showSlowHint && rel === 0}
        onSlowHintSeen={markSlowHintSeen}
        showRubHint={showRubHint && rel === 0}
        onRubHintSeen={markRubHintSeen}
        onPhraseOpened={noteRubOpened}
        onToggleLike={() => toggle(m.id, 'liked')}
        onToggleSave={() => toggle(m.id, 'saved')}
        onLearn={introLock ? null : () => { track('feed_learn', { module_id: m.id }); setOpenModule(m) }}
        knowledge={knowledgeOf(m)}
        recall={introLock ? null : recall}
        onLearnChanged={onLearnChanged}
        catchFeed={introLock ? null : catchFeed}
        onLock={rel === 0 ? catchFeed.setLocked : undefined}
      />
    )
  }

  // --paused: лента не видна (другая вкладка, окно серии, слой урока сверху) —
  // бесконечные анимации под ней гасятся в CSS (feed-media.css)
  return (
    <div className={visible ? 'feedV2' : 'feedV2 feedV2--paused'}>
      <FeedTabsHeader
        view={view} onSetView={setView} onShowDebug={() => setShowDebug(true)}
        onOpenSearch={() => setShowSearch(true)} filterActive={filterActive}
        isAdmin={isAdmin}
        soundOn={soundReady} soundEverOn={soundEverOn} onSoundOn={handleSoundOn}
      />
      {/* Оба вида смонтированы всегда (как вкладки оболочки): переключение
          «Рекомендации» ↔ «Мои уроки» не сбрасывает ленту и её слайд */}
      <div className={view === 'mine' ? 'feedViewStack' : 'feedViewStack feedViewHidden'}>
        <MyLessons
          visible={visible && view === 'mine'}
          modules={modules ?? []}
          startedIds={startedIds}
          bookmarkedLessons={bookmarkedLessons}
          diffVotes={diffVotes}
          onVoteDifficulty={voteDifficulty}
          filterActive={filterActive}
          passesFilter={passesMine}
          onResetFilter={resetDiffFilter}
          soundOn={soundReady}
          soundEverOn={soundEverOn}
          onSoundOn={handleSoundOn}
          onSoundOff={handleSoundOff}
          onSoundBlocked={handleSoundBlocked}
          reactions={reactions}
          likeCounts={social?.likeCount}
          onToggle={toggle}
          onOpen={m => { if (!introLock) setOpenModule(m) }}
          onOpenLesson={(lessonId, title) => openRef({ isModule: false, targetId: lessonId, targetTitle: title }, null)}
          onGoFeed={() => setView('feed')}
        />
      </div>
      <div className={view === 'feed' ? 'feedViewStack' : 'feedViewStack feedViewHidden'}>
        {modules === null ? (
          <div className="feedV2Scroll">
            <section className="feedSlide"><div className="feedSkeleton" /></section>
          </div>
        ) : len === 0 ? (
          <FeedEmptyState
            filterActive={filterActive} circleLen={circleLen} modulesCount={modules.length} error={error}
            onResetFilter={resetDiffFilter} onGoMine={() => setView('mine')}
          />
        ) : (
          <FeedSwiper
            feedModules={feedModules}
            pinnedId={pinnedId}
            active={feedActive}
            locked={catchFeed.locked}
            activeIdx={activeIdx}
            onActiveIdx={idx => { const id = feedModules[moduleOf(idx, len)]?.id; setActiveIdx(idx); recall.onSlide(id); catchFeed.onSlide(id) }}
            renderSlide={renderSlide}
          />
        )}
      </div>

      <GuestSaveHint activeIdx={activeIdx} user={user} onRequireAuth={onRequireAuth} />
      <FeedGames learnView={learnView} enabled={feedActive && !introLock} soundOn={soundReady} />
      {showDebug && <DebugPanel getFeedInfo={feedInfo} onClose={() => setShowDebug(false)} />}
      {showSearch && (
        <FeedSearchPanel
          modules={modules ?? []}
          diffSelected={diffSelected}
          onToggleDiff={toggleDiff}
          onClose={() => setShowSearch(false)}
          onJumpToModule={jumpToModule}
        />
      )}
    </div>
  )
}
