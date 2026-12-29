import { useState, useEffect } from 'react'
import { loadCurricula, saveCurriculum, deleteCurriculumFromServer, updateCurriculumStatus, setCurriculumDifficultyAdmin } from '../../shared/lib/curriculaApi.js'
import { supabase } from '../../shared/api/supabase.js'
import { moduleMediaChip } from '../lessons/moduleSceneModel.js'
import { findEnabledTemplate } from '../../shared/api/pushTemplatesApi.js'
import { sendPush } from '../../shared/api/pushApi.js'
import CurriculumView from '../lessons/CurriculumView.jsx'
import ModuleTitleEditor from './ModuleTitleEditor.jsx'
import AdminDifficultyChip from './AdminDifficultyChip.jsx'
import { difficultyMissingSummary } from './difficultyHint.js'
import { dbg } from '../../shared/lib/debug.js'

// Админ-вкладка «Модули» (ui v2, по макету admin.html): список модулей с
// чипами «видео есть/нет» и статусом публикации (чип-циклер: черновик →
// превью → опубликован → черновик, см. handleCycleStatus), «+ Новый модуль»,
// тап по строке — схема модуля, ✕ — удаление.
export default function AdminModulesTab({ onOpenCanvas, onOpenProduction, moduleToOpen = null, onModuleOpened }) {
  const [rows, setRows] = useState(null) // null = загрузка
  const [openModule, setOpenModule] = useState(null)
  const [busy, setBusy] = useState(false)
  // Модуль, у которого открыт редактор названия и переводов (ModuleTitleEditor)
  const [titleEdit, setTitleEdit] = useState(null)

  function refresh() {
    loadCurricula().then(setRows).catch(() => setRows([]))
  }
  useEffect(refresh, [])

  // Просьба снаружи: открыть схему конкретного модуля (возврат «назад» из
  // редактора урока — ShellV2). Показываем её сразу, не заставляя админа
  // искать модуль в списке руками
  useEffect(() => {
    if (!moduleToOpen?.id) return
    // Ответ на разовую просьбу извне, а не синхронизация состояния
    // playLessonId — ещё и сразу играть урок (▶ на плашке «Продолжить редактирование»): новый объект = одна просьба
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setOpenModule({ id: moduleToOpen.id, title: moduleToOpen.title, isPro: !!moduleToOpen.isPro, play: moduleToOpen.playLessonId ? { lessonId: moduleToOpen.playLessonId } : null })
    onModuleOpened?.()
  }, [moduleToOpen, onModuleOpened])

  // isPro=true — про-модуль: без Старта/Финала, скрыт от пользователей,
  // используется как супер-урок гонки (XP — после итогов гонки)
  async function handleCreate(isPro = false) {
    setBusy(true)
    try {
      const id = crypto.randomUUID()
      const title = isPro ? 'Про-модуль' : 'Новый модуль'
      await saveCurriculum(id, title, [], isPro)
      setOpenModule({ id, title, isPro })
      refresh()
    } finally { setBusy(false) }
  }

  // Черновик → превью (виден в ленте, без кнопки «Изучить фразу») →
  // опубликован (полностью живой) → снова черновик
  function nextStatus(m) {
    if (!m.published) return { published: true, previewOnly: true }
    if (m.preview_only) return { published: true, previewOnly: false }
    return { published: false, previewOnly: false }
  }

  async function handleCycleStatus(m) {
    const wasLive = m.published && !m.preview_only
    const next = nextStatus(m)
    // Оптимистично: чип переключается сразу, сервер — в фоне
    setRows(rs => rs.map(r => r.id === m.id ? { ...r, published: next.published, preview_only: next.previewOnly } : r))
    try { await updateCurriculumStatus(m.id, next) } catch { refresh(); return }
    // Триггер «публикация модуля» — именно переход В «опубликован» (а не в
    // превью): если есть включённый шаблон, предлагаем разослать пуш всем
    // подписчикам (с подтверждением, чтобы случайный тык не спамил)
    const nowLive = next.published && !next.previewOnly
    if (nowLive && !wasLive) {
      const t = await findEnabledTemplate('new_module')
      if (t && window.confirm(`Модуль опубликован. Разослать пуш «${t.title}» всем подписчикам?`)) {
        try {
          const r = await sendPush({ title: t.title, body: t.body, url: t.url, onlyMine: false })
          dbg('[push] new_module:', JSON.stringify(r))
        } catch (e) { dbg('[push] new_module failed:', e.message) }
      }
    }
  }

  // Сложность фразы от админа (null — «авто»): оптимистично, сбой — перечитать список
  async function handleDifficulty(m, value) {
    setRows(rs => rs.map(r => r.id === m.id ? { ...r, difficulty_admin: value } : r))
    try { await setCurriculumDifficultyAdmin(m.id, value) } catch { refresh() }
  }

  async function handleDelete(m) {
    if (!window.confirm(`Удалить модуль «${m.title}» со всеми уроками?`)) return
    setBusy(true)
    try {
      const ids = m.lesson_ids ?? []
      if (ids.length) {
        const { error } = await supabase.from('lessons').delete().in('id', ids)
        if (error) dbg('[ADMIN] delete lessons:', error.message)
      }
      await deleteCurriculumFromServer(m.id)
      localStorage.removeItem(`curr_lessons_${m.id}`)
      refresh()
    } finally { setBusy(false) }
  }

  if (openModule) {
    return (
      <div className="feedModuleScreen">
        <CurriculumView
          curriculumId={openModule.id}
          curriculumTitle={openModule.title}
          isPro={!!openModule.isPro}
          autoPlay={openModule.play ?? null}
          onBack={() => { setOpenModule(null); refresh() }}
          onOpenCanvas={onOpenCanvas}
          onOpenProduction={onOpenProduction}
        />
      </div>
    )
  }

  return (
    <div className="amScreen">
      <button className="amCreateBtn" onClick={() => handleCreate(false)} disabled={busy}>+ Новый модуль</button>
      <button className="amCreateBtn amCreatePro" onClick={() => handleCreate(true)} disabled={busy}>
        + Про-модуль (супер-урок гонки)
      </button>

      {difficultyMissingSummary(rows) && <p className="amDiffWarn" role="status" data-testid="difficulty-missing">{difficultyMissingSummary(rows)}</p>}

      {rows === null ? (
        <div className="amEmpty">Загрузка...</div>
      ) : rows.length === 0 ? (
        <div className="amEmpty">Модулей пока нет</div>
      ) : rows.map(m => (
        <div key={m.id} className="amRow">
          <button className="amRowMain" onClick={() => setOpenModule({ id: m.id, title: m.title, isPro: !!m.is_pro })}>
            <span className="amRowTitle">{m.title}</span>
            <span className="amRowSub">
              {(m.lesson_ids ?? []).length} уроков · {m.is_pro ? 'супер-урок гонки' : 'открыть схему'}
            </span>
            <span className="amChips">
              {m.is_pro
                ? <span className="amChip amChipPro">PRO</span>
                : <span className={moduleMediaChip(m).tone === 'ok' ? 'amChip amChipOk' : 'amChip amChipWarn'}>
                    {moduleMediaChip(m).text}
                  </span>}
            </span>
          </button>
          <button
            className="amChip amChipDim amChipBtn"
            onClick={() => setTitleEdit({ id: m.id, title: m.title })}
            title="Название и перевод">✎</button>
          {/* Про-модуль не публикуется в ленту — переключателя статуса у него нет */}
          {!m.is_pro && (
            <button
              className={
                !m.published ? 'amChip amChipDim amChipBtn'
                  : m.preview_only ? 'amChip amChipWarn amChipBtn'
                    : 'amChip amChipOk amChipBtn'
              }
              onClick={() => handleCycleStatus(m)}
              title="Переключить статус: черновик → превью → опубликован">
              {!m.published ? 'черновик' : m.preview_only ? 'превью' : 'опубликован'}
            </button>
          )}
          <button className="amDel" onClick={() => handleDelete(m)} disabled={busy} title="Удалить модуль">✕</button>
          {!m.is_pro && <AdminDifficultyChip row={m} onChange={v => handleDifficulty(m, v)} />}
        </div>
      ))}

      {titleEdit && (
        <ModuleTitleEditor
          moduleId={titleEdit.id}
          initialTitle={titleEdit.title}
          onClose={() => setTitleEdit(null)}
          onSaved={t => setRows(rs => rs.map(r => r.id === titleEdit.id ? { ...r, title: t } : r))}
        />
      )}
    </div>
  )
}
