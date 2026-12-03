import { lazy, Suspense, useState } from 'react'
import CanvasXpField from './CanvasXpField.jsx'
import WordAudioButton from './word-audio/WordAudioButton.jsx'
import AudioMetaBackfillBadge from './AudioMetaBackfillBadge.jsx'
import BrokenNodesBadge from './health/BrokenNodesBadge.jsx'
import { useLessonHealth } from './health/useLessonHealth.js'
import { useFinalModule } from './finalTab/useFinalModule.js'
import { computeMenuPos } from '../../shared/lib/menuPosition.js'
import { unlockLessonAudio } from '../../shared/lib/lessonAudioUnlock.js'
import { unlockSceneAudioForLesson } from '../scene/v2/sceneAudioUnlock.js'

const FinalTabPanel = lazy(() => import('./finalTab/FinalTabPanel.jsx')) // вкладка «Финал» (диалог Пита): отдельный чанк, нужна только админу и только по кнопке

// Правая группа кнопок шапки канваса — вынесена из CanvasPage.jsx (тот упирался
// в потолок 400 строк). Сама логика (что открывается по клику) остаётся в
// CanvasPage — сюда пробрасываются уже готовые сеттеры/колбэки, здесь только
// разметка кнопок в ряд.
export default function CanvasHeaderActions({
  unsaved, isSaving, loading, handleSave,
  isAdmin, filter, menuClosedAt, setFilterPos, setToolsPos,
  setPlayFrom, setShowPlayer, setIoNodes, setIoZones, setReviewNodes, setShowBatchGen,
  boardApiRef, lessonXp, setLessonXp, markDirty,
  switchToProduction, switchToCards, switchToWordCard, hasUnsynced, hasUnsyncedLogo, setShowPanel,
  zoneToolActive, onToggleZoneTool,
  lessonId, title,
  audioBackfill, sceneTab = null, onOpenScenes,
  nodes = [], files = [],
}) {
  // Сломанные ноды (файл потерян / ссылка 404 / пустой файл) — проверка ссылок в фоне, значок ⚠ со списком и телепортом к ноде
  const health = useLessonHealth({ nodes, files, enabled: !loading })
  const finalMod = useFinalModule(lessonId) // открытый урок — финал модуля: вкладка «Финал» открывается сама, сразу с его холстом (владелец 2026-12-03)
  const [finalClosedFor, setFinalClosedFor] = useState(null)
  const [showFinal, setShowFinal] = useState(false) // вкладка «Финал» (finalTab/): окно поверх холста, не про этот урок — финал любого модуля
  return (
    <div className="canvasPageActions">
      {/* Мигающая точка — есть несохранённые правки */}
      <button
        className="canvasPageSave"
        title={unsaved ? 'Есть несохранённые изменения' : 'Сохранить урок'}
        onClick={handleSave}
        disabled={isSaving || loading}
      >
        {isSaving ? '…' : '💾'}
        {unsaved && !isSaving && <span className="canvasPageSaveDot" />}
      </button>
      {isAdmin && (
        <button
          className={`canvasPageFilter${filter.activeCount ? ' canvasPageFilterOn' : ''}`}
          title={filter.activeCount
            ? `Фильтр включён (${filter.activeCount}) — нажми, чтобы изменить`
            : 'Фильтр по типам нод и по незагруженным файлам'}
          onClick={e => {
            if (Date.now() - menuClosedAt.current < 250) return
            setFilterPos(computeMenuPos(e.currentTarget.getBoundingClientRect()))
          }}
        >⛃{filter.activeCount ? ` ${filter.activeCount}` : ''}</button>
      )}
      {/* unlockLessonAudio — в самом тапе: плеер тут открывается без карточки запуска, иначе на iOS звуки интерфейса молчат */}
      <button className="canvasPagePlay" onClick={() => { unlockLessonAudio(); unlockSceneAudioForLesson(boardApiRef.current?.getNodes()); setPlayFrom(null); setShowPlayer(true) }}>▶</button>
      <button
        className="canvasPageShare"
        title="Поделиться уроком в JSON и импортировать готовый сценарий"
        disabled={loading}
        onClick={() => {
          setIoNodes(boardApiRef.current?.getNodes() ?? [])
          setIoZones(boardApiRef.current?.getZones() ?? [])
        }}
      >⇄</button>
      <button
        className="canvasPageShare canvasPageReview"
        title="Разбор урока: вся история чата сразу, ветки по выбранным ответам, замечания и правила"
        disabled={loading}
        onClick={() => setReviewNodes({ nodes: boardApiRef.current?.getNodes() ?? [], zones: boardApiRef.current?.getZones() ?? [] })}
      >Разбор</button>
      {/* Зона: рамкой с подписью группируешь ноды одного смыслового куска
          урока («Часть 2», «Тренировка вперемешку») — чисто для автора,
          на плеер не влияет. Активный инструмент подсвечен, как фильтр */}
      <button
        className={`canvasPageFilter${zoneToolActive ? ' canvasPageFilterOn' : ''}`}
        title="Зона: нарисовать рамку с подписью вокруг группы нод"
        disabled={loading}
        onClick={onToggleZoneTool}
      >▭</button>
      {/* Очистка урока — прямо в шапке: после неудачного импорта нужна
          сразу, а не через меню «ещё действия» */}
      <button
        className="canvasPageShare canvasPageClear"
        title="Очистить урок: удалить все ноды"
        disabled={loading}
        onClick={() => boardApiRef.current?.clearAll()}
      >🗑</button>
      {isAdmin && (
        <button
          className="canvasPageBatchGen"
          title="Массовая генерация озвучки и фото по всему уроку разом"
          disabled={loading}
          onClick={() => setShowBatchGen(true)}
        >⚡</button>
      )}
      {/* Библиотека озвучки слов (word-audio/): бейдж — неозвученные по всем урокам */}
      {isAdmin && (
        <WordAudioButton lessonId={lessonId} title={title} boardApiRef={boardApiRef} loading={loading} />
      )}
      {/* «Спектр: 3/12…» — пока useAudioMetaBackfill.js досчитывает мету
          голосовых; когда всё есть — пусто */}
      <AudioMetaBackfillBadge progress={audioBackfill} />
      <BrokenNodesBadge
        health={health} onFocus={id => boardApiRef.current?.focusNode(id)}
        onFix={rows => setShowBatchGen({ scope: rows })}
      />
      <button
        className="canvasPageTools"
        title="Ещё действия с холстом"
        disabled={loading}
        onClick={e => {
          if (Date.now() - menuClosedAt.current < 250) return
          setToolsPos(computeMenuPos(e.currentTarget.getBoundingClientRect()))
        }}
      >⋯</button>
      <CanvasXpField
        value={lessonXp}
        onChange={n => { setLessonXp(n); markDirty() }}
      />
      {/* «Граф» — текущая страница (подсвечена, как активная вкладка
          нижнего навбара), клик всё равно работает — просто сохраняет */}
      <button className="pageTabBtn pageTabBtnActive" onClick={handleSave} disabled={isSaving || loading}>
        Граф
      </button>
      {/* «Сцены» — вкладка со сценами урока (scenesTab/): окно поверх холста, сохранять не нужно;
          бейдж — число сцен, цвет — линтер (красный ошибки / жёлтый предупреждения) */}
      <button
        className={`pageTabBtn scTabNavBtn${sceneTab?.tone ? ` scTabNavBtn--${sceneTab.tone}` : ''}`}
        title="Сцены этого урока: динамичные и статичные, правила, открыть в редакторе"
        aria-label={`Сцены урока: ${sceneTab?.count ?? 0}${sceneTab?.tone === 'err' ? ', есть ошибки' : sceneTab?.tone === 'warn' ? ', есть предупреждения' : ''}`}
        onClick={onOpenScenes} disabled={loading}
      >
        Сцены<span className="scTabNavBadge">{sceneTab?.count ?? 0}</span>
      </button>
      {/* «Финал» — финал модуля как диалог Пита: разбор всех реплик с переводами, озвучка, JSON, запись в финал (finalTab/) */}
      <button className="pageTabBtn" title="Финал модуля — диалог Пита: разбор, озвучка, JSON" onClick={() => setShowFinal(true)} disabled={loading} data-testid="canvas-final-tab">
        Финал
      </button>
      {(showFinal || (finalMod && finalClosedFor !== lessonId)) && <Suspense fallback={null}><FinalTabPanel moduleId={finalMod} onClose={() => { setShowFinal(false); setFinalClosedFor(lessonId) }} /></Suspense>}
      <button className="pageTabBtn" onClick={switchToProduction} disabled={isSaving || loading}>
        Продакшен
      </button>
      <button className="pageTabBtn" onClick={switchToCards} disabled={isSaving || loading}>
        Карточки
      </button>
      <button className="pageTabBtn" onClick={switchToWordCard} disabled={isSaving || loading}>
        Справка
      </button>
      {/* Настройки урока — в самом правом краю шапки: заходят туда редко,
          а слева их место занял «назад» */}
      <div className="canvasSettingsBtnWrap">
        <button className="canvasSettingsBtn" onClick={() => setShowPanel(s => !s)}>⚙</button>
        {(hasUnsynced || hasUnsyncedLogo) && <span className="canvasSettingsBadge" />}
      </div>
    </div>
  )
}
