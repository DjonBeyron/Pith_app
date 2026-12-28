import { useCallback, useEffect, useMemo, useState } from 'react'
import { createPortal } from 'react-dom'
import FinalHeader from './FinalHeader.jsx'
import FinalCanvas from './FinalCanvas.jsx'
import FinalReview from './FinalReview.jsx'
import FinalLessonEditor from './lesson/FinalLessonEditor.jsx'
import FinalRules from './FinalRules.jsx'
import FinalJson from './FinalJson.jsx'
import { sendLogs } from '../../../shared/lib/logUpload.js'
import DialogVoiceBlock from '../../admin/speech/DialogVoiceBlock.jsx'
import PitDialogFinal from '../../dialog/PitDialogFinalLazy.jsx'
import { MIKAFE_PARTS as MIKAFE } from '../../dialog/engine/mikafeParts.js'
import { parseDialogJson } from '../../dialog/dialogImport.js'
import { savePitDialog, readPitDialog, dialogPrint } from '../../dialog/dialogApi.js'
import { migrateDialog } from '../../dialog/data/migrateDialog.js'
import { loadDialogVoice } from '../../dialog/dialogVoiceStore.js'
import { voiceStats, collectVoiceLines } from '../../dialog/dialogVoice.js'
import { pruneVoice, markInherited } from '../../dialog/dialogVoiceInherit.js'
import { loadOtherFinals, takenIdsOf } from '../../dialog/dialogOthers.js'
import { isSampleCopy } from '../../dialog/data/sampleCopy.js'
import { newFinalDialog, copyAsNew, freeId } from '../../dialog/data/newFinal.js'
import { patchId } from '../../dialog/canvas/finalMetaEdit.js'
import { loadCurricula } from '../../../shared/lib/curriculaApi.js'
import { unlockSceneAudio } from '../../scene/v2/sceneAudioUnlock.js'
import '../../../styles/canvas/final-tab.css'

const snap = (d, v) => (d ? dialogPrint({ ...d, voice: v }) : '') // отпечаток «диалог + озвучка»: так он и пишется в урок
const SAMPLE = snap(parseDialogJson(JSON.stringify(MIKAFE)).dialog, {}) // отпечаток действующего образца: диалог с тем же id, но другим текстом — устаревший образец
const SAMPLE_REV = [...SAMPLE].reduce((h, c) => (h * 33 + c.charCodeAt(0)) >>> 0, 5381).toString(36) // метка версии образца: кладётся в диалог при загрузке образца (dialog.sampleRev) — правки автора «устаревшим» его не делают
const stamp = () => new Date().toTimeString().slice(0, 8)

// Вкладка «Финал» канваса — полноэкранная, как «Разбор урока» (владелец 2026-12-03: «не отдельным окном, а полноценной вкладкой»). Финал модуля = диалог Пита (lessons.script.pitDialog).
// Шапка — как у классического урока (FinalHeader.jsx): 💾 записать, ▶ сыграть, ⇄ JSON, «Разбор», 🗑 убрать, ⚡ озвучка, вкладки «Граф / Финал / Правила». Режим занимает весь остальной экран.
// Источник правды — JSON диалога: холст правит его, разбор, озвучка и режим JSON показывают то же самое. Запись меняет только script.pitDialog (чат-ноды финала не трогаются),
// после записи диалог перечитывается с сервера (dialogApi.js) — строка статуса говорит «Записано и проверено» либо причину сбоя.
// Открыли в канвасе урок-финал модуля — вкладка открывается сама с его диалогом (moduleId, см. useFinalModule.js).
export default function FinalTabPanel({ onClose, moduleId = null }) {
  const [mods, setMods] = useState([])
  const [modId, setModId] = useState('')
  const [json, setJson] = useState('')
  const [voice, setVoice] = useState({})
  const [voiceOf, setVoiceOf] = useState(null) // для какого диалога загружена озвучка: до загрузки точку «не записано» не зажигаем
  const [note, setNote] = useState('')
  const [saved, setSaved] = useState('') // что сейчас лежит в финале на сервере (отпечаток): отличается от экрана — на 💾 мигает точка
  const [saving, setSaving] = useState(false)
  const [play, setPlay] = useState(0)
  const [tab, setTab] = useState('canvas')
  const [taken, setTaken] = useState(null) // id финалов ДРУГИХ уроков (null — ещё не прочитаны / сбой): занятый id — ошибка проверки, запись закрыта
  const mod = mods.find(m => m.id === modId) ?? null
  const finalId = mod?.lesson_ids?.at(-1) ?? null
  const parsed = useMemo(() => parseDialogJson(json, taken ? { takenIds: taken } : {}), [json, taken])
  const dialog = parsed.dialog

  const loadFinal = useCallback(async (list, id) => {
    setModId(id); setNote(''); setSaved(''); setTaken(null)
    const fin = list.find(m => m.id === id)?.lesson_ids?.at(-1)
    if (!fin) return
    loadOtherFinals(fin).then(f => setTaken(takenIdsOf(f))).catch(() => {}) // не прочиталось — уникальность id проверится ещё раз при записи
    try {
      const d = migrateDialog(await readPitDialog(fin)) // копия старого формата открывается уже с текстами в данных
      setJson(d ? JSON.stringify(d, null, 2) : ''); setSaved(snap(d, d?.voice ?? {}))
      setNote(d ? `На сервере в финале модуля: диалог «${d.id ?? '?'}», ходов ${d.turns?.length ?? 0}, озвучено реплик ${Object.keys(d.voice ?? {}).length}` : 'На сервере в финале этого модуля диалога НЕТ (там чат-урок) — загрузите JSON или образец (⇄) и запишите (💾)')
    } catch (e) { setNote(`Не получилось загрузить финал: ${e?.message ?? e}`) }
  }, [])
  useEffect(() => { // список модулей; открыли из урока-финала (moduleId) — его диалог грузится сразу
    loadCurricula().then(rows => { const list = rows.filter(r => (r.lesson_ids ?? []).length > 1); setMods(list); if (moduleId) loadFinal(list, moduleId) }).catch(() => {})
  }, [moduleId, loadFinal])
  useEffect(() => { // озвучка выбранного диалога: вшитая в диалог + свежая из настроек приложения (она главнее)
    let live = true
    if (!dialog) return undefined
    loadDialogVoice(dialog).then(m => { if (live) { setVoice({ ...(dialog.voice ?? {}), ...m }); setVoiceOf(dialog.id) } })
    return () => { live = false }
  }, [dialog?.id]) // eslint-disable-line react-hooks/exhaustive-deps

  const setDialog = d => { // правка с холста: JSON — единственный источник. Сменили id — вся озвучка (и свежая из настроек прежнего id) едет в диалог унаследованной: звучит, но файлы оригинала копия не удаляет
    const moved = dialog && d?.id !== dialog.id ? { ...d, voice: markInherited({ ...(d.voice ?? {}), ...voice }) } : d
    setJson(JSON.stringify(moved, null, 2))
  }
  const live = useMemo(() => (dialog ? pruneVoice(voice, collectVoiceLines(dialog).map(l => l.key)) : {}), [dialog, voice]) // в урок пишутся только реплики этого диалога: записи убранных реплик и чужого финала остаются в настройках, файлы не трогаются
  // «📤»: слова владельца о финале (и сам диалог файлом) уходят в GitHub, ветка logs — по ним правится диалог и свод правил (FinalRules.jsx)
  const sendNote = (comment, opts) => sendLogs({ comment, ...opts, journal: { name: `pithy-final-${dialog?.id ?? 'empty'}.json`, text: json || '(диалога нет)' }, debugLines: [], last: null })
  const download = () => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify({ ...dialog, voice: live }, null, 2)], { type: 'application/json' })); a.download = `${dialog.id ?? 'final'}.pit-dialog.json`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000) }
  async function save(remove) {
    if (!finalId) return
    const what = remove ? 'УБРАТЬ диалог из финала' : 'ЗАПИСАТЬ диалог в финал'
    if (!window.confirm(`${what} модуля «${mod.title}»? Игроки этого модуля увидят ${remove ? 'обычный чат-финал' : 'диалог вместо чат-финала'}.`)) return
    setSaving(true)
    try {
      if (!remove) { // id финала свободен? Проверяем по свежему списку: за время правки его мог занять другой урок
        const ids = await loadOtherFinals(finalId).then(takenIdsOf).catch(() => null)
        if (ids) setTaken(ids)
        if (ids?.includes(dialog.id)) { setNote(`⚠ НЕ записано: id «${dialog.id}» уже занят финалом другого урока — дайте этому финалу свой id (кнопка ниже)`); setSaving(false); return }
        if (!ids && !window.confirm('Не удалось проверить, свободен ли id финала (нет связи с сервером?). Если такой же id у финала другого урока, они разделят озвучку и замечания. Записать всё равно?')) { setSaving(false); return }
      }
      await savePitDialog(finalId, remove ? null : { ...dialog, voice: live }); setSaved(remove ? '' : snap(dialog, live))
      setNote(remove ? `✓ Убрано и проверено: финал снова чат-урок · ${stamp()}` : `✓ Записано и проверено: сервер вернул тот же диалог, ходов ${dialog.turns?.length ?? 0}, озвучено реплик ${Object.keys(live).length} · ${stamp()}`)
    } catch (e) { setNote(`⚠ НЕ записано: ${e?.message ?? e}`) }
    setSaving(false)
  }
  const onFile = async e => { const f = e.target.files?.[0]; if (f) { setJson(await f.text()); setNote(`Загружен файл «${f.name}» — в финал ещё не записан (💾)`); e.target.value = '' } }
  const errors = parsed.problems.filter(p => p.level === 'error').length
  const warns = parsed.problems.length - errors
  const dirty = !!finalId && !!dialog && voiceOf === dialog.id && snap(dialog, live) !== saved // как точка на «Сохранить» у обычного урока: есть что отправить на сервер
  const unvoiced = useMemo(() => { if (!dialog || voiceOf !== dialog.id) return 0; const v = voiceStats(dialog, voice); return v.mia.total - v.mia.done + v.pit.total - v.pit.done }, [dialog, voice, voiceOf]) // неозвученные реплики: Мия в сцене будет МОЛЧАТЬ (журнал владельца v3.3.443)
  const check = dialog ? { tone: errors ? 'err' : warns ? 'warn' : '', text: errors ? `Ошибок: ${errors}` : warns ? `Замечаний: ${warns}` : 'Проверка чиста' } : null
  const takeSample = () => { // образец ЗАМЕНЯЕТ диалог на экране: о своём финале спрашиваем всегда, о копии образца — тоже (правки автора в ней пропадут)
    if (dialog && !window.confirm(isSampleCopy(dialog) ? 'Заменить диалог свежим образцом «Микафе»? Ваши правки в этой копии пропадут.' : `На экране ваш финал «${dialog.title || dialog.id}» — это НЕ образец. Заменить его образцом «Микафе»? Весь текст финала пропадёт.`)) return
    if (taken?.includes(MIKAFE.id)) { setNote(`⚠ Образец не загружен: id «${MIKAFE.id}» уже занят финалом другого урока. Возьмите «Новый финал» или откройте тот финал и сделайте «Копию как новый»`); return }
    setJson(JSON.stringify({ ...MIKAFE, sampleRev: SAMPLE_REV }, null, 2)); setNote('Загружен образец «Микафе» — в финал ещё не записан (💾)')
  }
  const takeNew = () => { if (dialog && !window.confirm('Начать новый пустой финал? Диалог на экране заменится каркасом (в уроке ничего не изменится, пока не нажмёте 💾).')) return; setJson(JSON.stringify(newFinalDialog(taken ?? []), null, 2)); setNote('Новый финал: замените заглушки «ЗАПОЛНИТЕ» своим текстом (панель «Сцена», ноды, «Репетиция») — до этого запись закрыта') }
  const takeCopy = () => { const c = copyAsNew(dialog, voice, taken ?? []); setJson(JSON.stringify(c, null, 2)); setNote(`Копия под новым id «${c.id}»: озвучка работает как унаследованная (файлы оригинала копия не удаляет). В финал ещё не записана (💾)`) }
  const idTaken = !!dialog && !!taken?.includes(dialog.id)
  const stale = !!dialog && isSampleCopy(dialog) && dialog.sampleRev !== SAMPLE_REV && snap({ ...dialog, sampleRev: undefined }, {}) !== SAMPLE // НАСТОЯЩАЯ копия образца (его id и его ходы) взята из ПРЕЖНЕЙ версии: предлагаем свежую; свой финал с тем же id плашку не получает. Свои правки после загрузки образца (холст, «Разбор») плашку не возвращают (владелец 2026-12-11)
  const empty = <p className="ftEmpty">Диалога нет: выберите модуль слева вверху, либо начните «Новый финал», возьмите образец «Микафе» или импортируйте .json (кнопка ⇄).</p>

  return createPortal(
    <div className="ftPage" role="region" aria-label="Финал модуля — диалог Пита">
      <FinalHeader mods={mods} modId={modId} onModule={id => loadFinal(mods, id)} tab={tab} setTab={setTab} dialog={dialog} canSave={!!finalId && !!dialog && errors === 0} dirty={dirty} saving={saving}
        onSave={() => save(false)} onRemove={() => save(true)} onPlay={() => { unlockSceneAudio(); setPlay(n => n + 1) }} onClose={onClose} check={check} unvoiced={unvoiced} sendNote={sendNote} onNote={setNote} />
      {(note || parsed.error) && <p className={`canvasSyncStatus${parsed.error || note.startsWith('⚠') ? ' ftNote--err' : ''}`} role="status">{parsed.error ?? note}</p>}
      {stale && <p className="canvasSyncStatus ftNote--err">Вышла новая версия образца «Микафе»{dialog.lesson ? '' : ' — в нём нет «Урока с Питом»'}. Новый образец заменит текст диалога (озвучка совпавших реплик останется), потом запишите 💾. <button type="button" className="ftSampleBtn" onClick={takeSample} data-testid="final-take-sample">Загрузить новый образец</button></p>}
      {idTaken && <p className="canvasSyncStatus ftNote--err" data-testid="final-id-taken">id «{dialog.id}» уже занят финалом другого урока: по id хранятся озвучка, замечания и отметки ученика. Запись закрыта, пока id не свой. <button type="button" className="ftSampleBtn" onClick={() => setDialog(patchId(dialog, freeId(dialog.id, taken)))} data-testid="final-new-id">Дать новый id</button></p>}
      <div className="ftMain">
        {tab === 'canvas' && (dialog ? <FinalCanvas dialog={dialog} voice={voice} onChange={setDialog} /> : empty)}
        {tab === 'review' && (dialog ? <FinalReview dialog={dialog} voice={voice} onChange={setDialog} /> : empty)}
        {tab === 'lesson' && (dialog ? <FinalLessonEditor dialog={dialog} onChange={setDialog} /> : empty)}
        {tab === 'voice' && (dialog ? <div className="ftPad"><DialogVoiceBlock dialog={dialog} voice={voice} onVoice={setVoice} /></div> : empty)}
        {tab === 'rules' && <FinalRules />}
        {tab === 'json' && <FinalJson json={json} onJson={setJson} canExport={!!dialog} onExport={download} onFile={onFile} onSample={takeSample} onNew={takeNew} onCopy={dialog ? takeCopy : null} />}
      </div>
      {play > 0 && dialog && <div className="dlgOverlay"><PitDialogFinal key={play} dialog={{ ...dialog, voice: live }} lessonId={null} finalTicket={null} onClose={() => setPlay(0)} onSummaryClose={() => setPlay(0)} /></div>}
    </div>,
    document.body,
  )
}
