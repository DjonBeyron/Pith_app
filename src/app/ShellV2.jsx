import { useState, useEffect, useCallback, lazy, Suspense } from 'react'
import FeedTab from '../features/feed/FeedTab.jsx'
import ProfileV2 from '../features/profile/ProfileV2.jsx'
import AuthTab from '../features/auth/AuthTab.jsx'
import SettingsTab from '../features/settings/SettingsTab.jsx'
import GearIcon from '../shared/ui/GearIcon.jsx'
import BackButton from '../shared/ui/BackButton.jsx'
import RatingTab from '../features/rating/RatingTab.jsx'
import RaceGlobalPopups from '../features/race/RaceGlobalPopups.jsx'
import { useRaceFlame } from '../features/race/useRaceFlame.js'
import { useRewardsDot } from './useRewardsDot.js'
import OrientationGuard from '../shared/ui/OrientationGuard.jsx'
import UpdateToast from './UpdateToast.jsx'
import { lazyRetry } from '../shared/lib/lazyRetry.js'
import InstallPrompt from '../shared/ui/InstallPrompt.jsx'
import EnergyBadge from './EnergyBadge.jsx'
import TicketBadge from './TicketBadge.jsx'
import LevelBadge from './LevelBadge.jsx'
import { useAdmin } from './AdminContext.jsx'
import { useAuth } from '../shared/lib/useAuth.js'
import { useStreakGate } from '../features/streak/useStreakGate.js'
import { useLessonNav } from './LessonNavContext.jsx'
import StreakGateOverlay from '../features/streak/StreakGateOverlay.jsx'
import LessonEditorOverlays from './LessonEditorOverlays.jsx'
import ResumeEditingToast from '../shared/ui/ResumeEditingToast.jsx'
import { shouldShowResumeToast } from '../shared/lib/resumeToastVisible.js'
import { playLastLesson } from './playLastLesson.js'
import { prefetchPlayerDebugUi } from '../shared/lib/usePlayerDebugUi.js'
import { bootWordLaneProbe } from '../features/player/modules/rotate-phone/wordLaneDebugBoot.js'
import { prefetchAudioSettings } from '../shared/lib/audioSettings.js'
import { prefetchAudioStaticWaveform } from '../shared/lib/useAudioStaticWaveform.js'
import { prefetchFeedSignals } from '../shared/lib/ranking/feedSignalsStore.js'
import { usePromptGroupSync } from '../shared/lib/prompts/usePromptGroupSync.js'
import { useLevelTracking } from '../shared/lib/level/useLevelTracking.js'
import { armMotionOnGesture } from '../shared/lib/motionPermission.js'
import ShellNav from './ShellNav.jsx'
import PromptHost from './PromptHost.jsx'
import LearnTab from '../features/learn/LearnTab.jsx'
import { useLearnData } from '../features/learn/useLearnData.js'
import { useMemoryFresh } from '../features/learn/memoryFresh.js'
import { useMemoryTab } from '../features/learn/memoryTab.js'
import { useShellOpenEvents } from './useShellOpenEvents.js'
import { onProfileHome } from '../shared/lib/profileHomeEvent.js'
import { useSplashGone } from './useSplashGone.js'
import { useIntroFlow } from '../features/intro/useIntroFlow.js'
import IntroHost from '../features/intro/IntroHost.jsx'

// Код-сплиттинг: админка нужна только is_admin — обычный пользователь этот
// chunk даже не скачивает (см. PROJECT.md, этап 2). Редакторы — там же, в
// LessonEditorOverlays.jsx
const AdminV2         = lazy(() => lazyRetry(() => import('../features/admin/AdminV2.jsx'), 'admin'))

// Новая оболочка (ui v2, миграция по PROJECT.md): нижний бар Уроки/Профиль
// (+Админ для is_admin). Пока: лента — заглушка (шаг 3 миграции),
// профиль и админ — существующие вкладки внутри новой оболочки.
export default function ShellV2() {
  // Пуш повторения открывает приложение сразу в «Моей памяти» (?tab=learn,
  // миграция 20260925180000_push_review_due.sql)
  const [tab, setTabRaw] = useState(() => (new URLSearchParams(location.search).get('tab') === 'learn' ? 'learn' : 'feed'))
  // Canvas-редактор урока (админ, «✎» на схеме модуля) — оверлеем поверх
  // оболочки: лента под ним не размонтируется и не теряет позицию
  const [canvasLesson, setCanvasLesson] = useState(null)
  // Продакшен-редактор (линейный список сообщений) — тот же оверлей-паттерн,
  // над теми же данными урока, что и canvas (см. PROJECT.md)
  const [productionLesson, setProductionLesson] = useState(null)
  // Редактор колоды «Карточки повтора» того же урока (features/reviewCards)
  const [cardsLesson, setCardsLesson] = useState(null)
  const [wordCardLesson, setWordCardLesson] = useState(null)
  // Модуль, который админ-вкладка откроет по возвращении из редактора («назад» в канвасе ведёт в схему модуля)
  const [moduleRequest, setModuleRequest] = useState(null)
  // Всплывашка «продолжить редактирование» закрыта на этот сеанс (сама по таймеру не прячется)
  const [resumeClosed, setResumeClosed] = useState(false)
  // Сигнал вкладке «Рейтинг» открыть страницу гонки (из попапа-анонса)
  const [raceOpenTick, setRaceOpenTick] = useState(0)
  // Настройки доступны и гостю (не только залогиненному, см. ProfileV2) —
  // например, инструкция «Как установить» нужна ДО регистрации
  const [guestSettings, setGuestSettings] = useState(false)
  // isAdmin — эффективный (гаснет в «режиме пользователя»), isRealAdmin — настоящий.
  // Настоящим держим только кнопку «Админ» и саму админку: иначе, включив режим,
  // выключить его было бы нечем
  const { isAdmin, isRealAdmin, userMode, newbie, loading: adminLoading } = useAdmin()
  const { user } = useAuth()
  usePromptGroupSync(user?.id) // доля и группа контрольной группы без вопросов Пита (доля — на старте, группа — при входе)
  useLevelTracking(user?.id) // уровень по поведению: события журнала → модель, сохранение (A2)
  const { gate, closeGate } = useStreakGate() // ежедневное окно серии: показывать или нет — решает сервер (первый заход в сутки)
  const splashGone = useSplashGone() // лого стартового сплэша уже улетело: до этого ленту не паузим, знакомство не зовёт
  // «Моя память»: данные живут здесь — по ним же точка на вкладке
  const learn = useLearnData(!!user)
  const memoryFresh = useMemoryFresh(tab === 'learn') // точка на «Памяти»: есть что повторить сегодня или новое слово из урока
  // Вкладка «Память» у нового пользователя (нет слов) скрыта, с первым словом появляется и мерцает до нажатия; скрытая, но открытая — уводит на «Уроки» (memoryTab.js)
  const { overlay: lessonOverlay, openRef } = useLessonNav()
  // Знакомство (features/intro): приглашение Пита в ленте, первая игра, рассказ во вкладке «Память». Пока идёт рассказ, вкладки не переключаются
  const intro = useIntroFlow({ userId: user?.id ?? null, view: learn.view, viewError: learn.error, tab, setTab: setTabRaw, hold: !splashGone || !!gate || !!lessonOverlay || adminLoading, admin: isRealAdmin && !newbie })
  const navLocked = intro.navLocked
  const setTab = useCallback(t => { if (!navLocked) setTabRaw(t) }, [navLocked])
  const memoryTab = useMemoryTab({ view: learn.view, fresh: memoryFresh, tab, setTab, force: intro.memoryForce })
  const learnDot = !!(learn.view?.today.picked.length || learn.view?.today.phrase) || memoryFresh
  const learnSleeping = !learnDot && !!learn.view?.sleeping // всё повторено — мозг на вкладке спит
  const raceFlame = useRaceFlame() // активная супергонка — огонёк над кубком в панели
  const rewardsDot = useRewardsDot(!!user) // есть неполученная ежедневная награда — значок «Профиль» мерцает
  useShellOpenEvents(setTab, isRealAdmin) // мостик «Продолжить фразу» из итога повторения: здесь только переход на «Уроки» (openModuleEvent.js)
  // Нажатие на активный «Профиль» закрывает и настройки гостя (у залогиненного это делает ProfileV2)
  useEffect(() => onProfileHome(() => setGuestSettings(false)), [])
  // ?tab= прочитан при старте — убираем из адреса (перезагрузка не должна
  // снова открывать ту же вкладку)
  useEffect(() => {
    const params = new URLSearchParams(location.search)
    if (!params.has('tab')) return
    params.delete('tab')
    history.replaceState(null, '', location.pathname + (params.size ? `?${params}` : '') + location.hash)
  }, [])

  // На всякий случай: убираем возможный след старого фикса высоты
  // (iOS 26 рисует только 812px окна — растягивать DOM бесполезно,
  // низ просто обрезался; см. дебаг 3.2.726)
  useEffect(() => {
    document.documentElement.style.removeProperty('--v2-app-h')
    // Видят ли не-админы кнопку «⬇ лог» и версию в шапке урока (настройка из
    // базы). Спрашиваем здесь, на старте: к открытию урока ответ уже есть, и
    // шапка рисуется сразу правильной, без выскакивающей через полсекунды кнопки
    bootWordLaneProbe(prefetchPlayerDebugUi()) // при включённой отладке — пробник доступов и звука (журнал «Скачать отладку» в игре «Повтори за диктором»)
    prefetchAudioStaticWaveform() // заморозка спектра голосовых (тоже глобальная настройка) — по той же причине
    // Глобальные настройки звука (громкость звуков интерфейса, чувствительность эквалайзера)
    prefetchAudioSettings()
    prefetchFeedSignals() // конфиг движка порядка ленты (app_settings.feed_signals) — один запрос на старт, дальше кэш
    // Датчик движения: согласие уже давали — тихо продлеваем на первом касании
    armMotionOnGesture()
  }, [])

  // Окно серии открыто и сплэш ушёл — лента под ним замолкает (у вернувшегося
  // пользователя звук может быть включён с прошлого раза). То же — пока сверху
  // лежит слой урока (LessonNavOverlay: закладка из «Моих уроков», переход по
  // lesson_ref): лента под ним не видна, но её видео крутило декодер, а
  // скелетон — блик все 10 минут урока (датчик на iPhone: video=4/1,
  // feedSkelShine весь урок). Пул видео при этом не размонтируется — только
  // паркуется, разблокировка звука остаётся
  const feedPaused = (!!gate && splashGone) || !!lessonOverlay || intro.feedHold

  return (
    <PromptHost feedActive={tab === 'feed' && !intro.lock}>
    <div className="shellV2">
      <OrientationGuard />
      <InstallPrompt />
      <UpdateToast tab={tab} />
      {/* Верхняя панель игрока: слева уровень + золотые билеты (мельче, у
          самого верха), справа энергия. Версия приложения — в админке
          (AdminV2) и на стартовом сплэше (index.html), не в ленте */}
      {tab !== 'profile' && tab !== 'admin' && (
        <>
          <div className="hudBarLeft">
            <LevelBadge />
            <TicketBadge />
          </div>
          <div className="hudBarRight">
            <EnergyBadge />
          </div>
        </>
      )}

      {/* Все вкладки смонтированы всегда: переключение — только видимость.
          Нет перезагрузок и моргания, лента греет видео с самого старта,
          скролл и данные не теряются */}
      <div className="shellV2Content">
        <div className={tab === 'feed' ? 'shellV2Tab' : 'shellV2Tab shellV2TabHidden'}>
          <FeedTab
            visible={tab === 'feed' && !feedPaused}
            onOpenCanvas={setCanvasLesson}
            onRequireAuth={() => setTab('profile')}
            learnView={learn.view}
            onLearnChanged={learn.reload}
            introLock={intro.lock} intro={intro.feed}
          />
        </div>
        <div className={tab === 'learn' ? 'shellV2Tab' : 'shellV2Tab shellV2TabHidden'}>
          <LearnTab learn={learn} visible={tab === 'learn'} isLoggedIn={!!user} onRequireAuth={() => setTab('profile')} intro={intro.learn} />
        </div>
        <div className={`shellV2Tab shellV2Tab--pattern${tab === 'rating' ? '' : ' shellV2TabHidden'}`}>
          <RatingTab visible={tab === 'rating'} openRaceTick={raceOpenTick} />
        </div>
        <div className={`shellV2Tab shellV2Tab--pattern${tab === 'profile' ? '' : ' shellV2TabHidden'}`}>
          {user ? (
            <ProfileV2 visible={tab === 'profile'} userEmail={user.email} onOpenCanvas={setCanvasLesson}
              learnView={learn.view} onLearnChanged={learn.reload} />
          ) : guestSettings ? (
            <div className="pvSettingsScreen">
              <BackButton onClick={() => setGuestSettings(false)} label="Профиль" className="pvBack" />
              <div className="shellV2Panel"><SettingsTab learnView={learn.view} onLearnChanged={learn.reload} isGuest /></div>
            </div>
          ) : (
            <div className="shellV2Panel pvGuestPanel">
              <div className="pvHead">
                <button className="pvGear" onClick={() => setGuestSettings(true)} title="Настройки">
                  <GearIcon />
                </button>
              </div>
              <AuthTab onLoginSuccess={() => {}} />
            </div>
          )}
        </div>
        {isRealAdmin && (
          <div className={tab === 'admin' ? 'shellV2Tab' : 'shellV2Tab shellV2TabHidden'}>
            <Suspense fallback={<div className="shellV2Panel">Загрузка…</div>}>
              <AdminV2
                onOpenCanvas={setCanvasLesson}
                onOpenProduction={setProductionLesson}
                onOpenCards={setCardsLesson}
                openModule={moduleRequest}
                onModuleOpened={() => setModuleRequest(null)}
                learnView={learn.view} /* память админа — предпросмотр в окне «Сигналы ленты», без второго запроса */ />
            </Suspense>
          </div>
        )}
      </div>

      <ShellNav tab={tab} setTab={setTab} memoryTab={memoryTab.state} onMemoryTap={memoryTab.onTap} memoryHello={memoryTab.hello} memoryPop={intro.memoryPop} navLocked={navLocked} learnDot={learnDot} learnSleeping={learnSleeping} raceFlame={raceFlame} rewardsDot={rewardsDot} isRealAdmin={isRealAdmin} userMode={userMode || newbie} />

      {/* Админу во вкладке «Админ»: вернуться к уроку, который правил в прошлый раз (resumeToastVisible.js) */}
      {shouldShowResumeToast({ isAdmin, tab, resumeClosed, editorOpen: !!(canvasLesson || productionLesson || cardsLesson || wordCardLesson) }) && (
        <ResumeEditingToast
          onOpen={lesson => { setResumeClosed(true); setCanvasLesson({ id: lesson.id, moduleLessons: [], module: lesson.module ?? null }) }}
          /* ▶ — сразу играть: схема модуля + карточка запуска (playLastLesson.js); урок без модуля — отдельным слоем */
          onPlay={lesson => playLastLesson(lesson, { openModule: setModuleRequest, openLesson: l => openRef({ isModule: false, targetId: l.id, targetTitle: l.title }, null) })}
          onClose={() => setResumeClosed(true)}
        />
      )}

      {/* Окно серии — первое на старте: попапы гонки ждут, пока его закроют,
          иначе два полноэкранных окна легли бы друг на друга */}
      {gate && <StreakGateOverlay state={gate.state} res={gate.res} onClose={closeGate} ready={splashGone} />}

      <IntroHost {...intro.host} />

      {/* Попапы супергонки: анонс недели и итоги — поверх любой вкладки */}
      {!gate && !navLocked && !intro.host.overlay && <RaceGlobalPopups onOpenRace={() => { setTab('rating'); setRaceOpenTick(t => t + 1) }} />}

      <LessonEditorOverlays
        canvasLesson={canvasLesson} setCanvasLesson={setCanvasLesson}
        productionLesson={productionLesson} setProductionLesson={setProductionLesson}
        cardsLesson={cardsLesson} setCardsLesson={setCardsLesson}
        wordCardLesson={wordCardLesson} setWordCardLesson={setWordCardLesson}
        onBackToModule={m => {
          if (!m?.id || !isAdmin) return
          setModuleRequest(m)
          setTab('admin')
        }}
      />
    </div>
    </PromptHost>
  )
}
