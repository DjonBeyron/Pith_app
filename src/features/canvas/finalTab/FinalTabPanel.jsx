import { useCallback, useEffect, useMemo, useState } from 'react'
import { createPortal } from 'react-dom'
import { X } from 'lucide-react'
import FinalCanvas from './FinalCanvas.jsx'
import DialogReview from '../../dialog/review/DialogReview.jsx'
import DialogVoiceBlock from '../../admin/speech/DialogVoiceBlock.jsx'
import { MIKAFE } from '../../dialog/engine/mikafeSample.js'
import { parseDialogJson } from '../../dialog/dialogImport.js'
import { savePitDialog } from '../../dialog/dialogApi.js'
import { loadDialogVoice } from '../../dialog/dialogVoiceStore.js'
import { loadCurricula } from '../../../shared/lib/curriculaApi.js'
import { loadScript } from '../../../shared/lib/lessonsApi.js'
import '../../../styles/canvas/scenes-tab.css'
import '../../../styles/canvas/final-tab.css'

// Вкладка «Финал» канваса (владелец 2026-12-01: «отдельным канвасом и режимом разбор»; 2026-12-03: нодовый ХОЛСТ финала с правкой прямо на нодах, два сценария, импорт / экспорт JSON; открыли урок-финал — вкладка открывается сама): финал модуля = диалог Пита (lessons.script.pitDialog). Здесь: выбрать модуль (берётся его финал — последний урок),
// загрузить диалог из финала / из JSON-файла / образец «Микафе», проверить его РАЗБОРОМ (все ходы, реплики с переводами, ответы, подсказки, что не озвучено и чего не хватает — без говорения),
// озвучить (Мия — её голос, Пит — свой) и записать в финал выбранного модуля. Запись меняет только script.pitDialog (чат-ноды финала не трогаются). Окно поверх холста, холст не сохраняется.
export default function FinalTabPanel({ onClose, moduleId = null }) {
  const [mods, setMods] = useState([])
  const [modId, setModId] = useState('')
  const [json, setJson] = useState('')
  const [voice, setVoice] = useState({})
  const [note, setNote] = useState('')
  const [tab, setTab] = useState('canvas') // canvas | review | json
  const mod = mods.find(m => m.id === modId) ?? null
  const finalId = mod?.lesson_ids?.at(-1) ?? null
  const parsed = useMemo(() => parseDialogJson(json), [json])
  const dialog = parsed.dialog

  const loadFinal = useCallback(async (list, id) => {
    setModId(id); setNote('')
    const fin = list.find(m => m.id === id)?.lesson_ids?.at(-1)
    if (!fin) return
    try {
      const raw = await loadScript(fin)
      const d = raw?.script?.pitDialog ?? null
      setJson(d ? JSON.stringify(d, null, 2) : '')
      setNote(d ? 'Загружен диалог из финала модуля' : 'В финале этого модуля диалога нет (там чат-урок) — загрузите JSON или образец')
    } catch (e) { setNote(`Не получилось загрузить финал: ${e?.message ?? e}`) }
  }, [])
  useEffect(() => { // список модулей; открыли из урока-финала (moduleId) — его диалог грузится сразу
    loadCurricula().then(rows => { const list = rows.filter(r => (r.lesson_ids ?? []).length > 1); setMods(list); if (moduleId) loadFinal(list, moduleId) }).catch(() => {})
  }, [moduleId, loadFinal])
  useEffect(() => {
    const onKey = e => { if (e.key === 'Escape') onClose() }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [onClose])
  useEffect(() => { // озвучка выбранного диалога: вшитая в диалог + свежая из настроек приложения (она главнее)
    let live = true
    if (!dialog) return undefined
    loadDialogVoice(dialog).then(m => { if (live) setVoice({ ...(dialog.voice ?? {}), ...m }) })
    return () => { live = false }
  }, [dialog?.id]) // eslint-disable-line react-hooks/exhaustive-deps

  const pickModule = id => loadFinal(mods, id)
  const setDialog = d => setJson(JSON.stringify(d, null, 2)) // правка с холста: JSON — единственный источник, разбор и озвучка видят её сразу
  const download = () => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify({ ...dialog, voice }, null, 2)], { type: 'application/json' })); a.download = `${dialog.id ?? 'final'}.pit-dialog.json`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000) }
  async function save(remove) {
    if (!finalId) return
    const what = remove ? 'УБРАТЬ диалог из финала' : 'ЗАПИСАТЬ диалог в финал'
    if (!window.confirm(`${what} модуля «${mod.title}»? Игроки этого модуля увидят ${remove ? 'обычный чат-финал' : 'диалог вместо чат-финала'}.`)) return
    try { await savePitDialog(finalId, remove ? null : { ...dialog, voice }); setNote(remove ? 'Убрано: финал снова чат-урок' : 'Записано: финал модуля теперь диалог') } catch (e) { setNote(`Не получилось: ${e?.message ?? e}`) }
  }
  const onFile = async e => { const f = e.target.files?.[0]; if (f) { setJson(await f.text()); setNote(`Загружен файл «${f.name}»`); e.target.value = '' } }
  const errors = parsed.problems.filter(p => p.level === 'error').length

  return createPortal(
    <div className="scTabOverlay" onMouseDown={onClose}>
      <div className={`scTab${tab === 'canvas' ? ' ftWide' : ''}`} role="dialog" aria-modal="true" aria-label="Финал модуля — диалог Пита" onMouseDown={e => e.stopPropagation()}>
        <div className="scTabTop">
          <span className="scTabTopTitle">Финал — диалог Пита</span>
          <button type="button" className="scTabClose" aria-label="Закрыть вкладку «Финал»" title="Закрыть" onClick={onClose}><X size={18} aria-hidden="true" /></button>
        </div>
        <div className="scTabScroll">
          <div className="ftRow">
            <select className="ftSel" value={modId} onChange={e => pickModule(e.target.value)} aria-label="Модуль">
              <option value="">— финал какого модуля —</option>
              {mods.map(m => <option key={m.id} value={m.id}>{m.title || m.id}</option>)}
            </select>
            <button type="button" className="ftBtn" onClick={() => { setJson(JSON.stringify(MIKAFE, null, 2)); setNote('Загружен образец «Микафе»') }}>Образец «Микафе»</button>
            <label className="ftBtn">Импорт .json…<input type="file" accept=".json,application/json" onChange={onFile} hidden /></label>
            <button type="button" className="ftBtn" disabled={!dialog} onClick={download}>Экспорт .json</button>
            <button type="button" className="ftBtn ftBtn--go" disabled={!finalId || !dialog || errors > 0} onClick={() => save(false)} data-testid="final-save">Записать в финал</button>
            <button type="button" className="ftBtn" disabled={!finalId} onClick={() => save(true)}>Убрать из финала</button>
          </div>
          {note && <p className="ftNote" role="status">{note}</p>}
          {parsed.error && <p className="ftNote ftNote--err" role="alert">{parsed.error}</p>}
          {dialog && <DialogVoiceBlock dialog={dialog} voice={voice} onVoice={setVoice} />}
          <div className="ftTabs" role="tablist">
            <button type="button" role="tab" aria-selected={tab === 'canvas'} className={tab === 'canvas' ? 'is-on' : ''} onClick={() => setTab('canvas')}>Холст</button>
            <button type="button" role="tab" aria-selected={tab === 'review'} className={tab === 'review' ? 'is-on' : ''} onClick={() => setTab('review')}>Разбор</button>
            <button type="button" role="tab" aria-selected={tab === 'json'} className={tab === 'json' ? 'is-on' : ''} onClick={() => setTab('json')}>JSON</button>
          </div>
          {tab === 'canvas' && (dialog ? <FinalCanvas dialog={dialog} voice={voice} onChange={setDialog} /> : <p className="ftNote">Диалога нет: выберите модуль, загрузите образец «Микафе» или файл .json — холст появится здесь.</p>)}
          {tab === 'canvas' && parsed.problems.length > 0 && <ul className="ftProblems">{parsed.problems.map((p, i) => <li key={i} className={p.level === 'error' ? 'is-err' : ''}>{p.level === 'error' ? 'Ошибка' : 'Замечание'} · {p.path}: {p.text}</li>)}</ul>}
          {tab === 'canvas' ? null : tab === 'review'
            ? <div className="ftReview"><DialogReview dialog={dialog} voice={voice} /></div>
            : <textarea className="ftJson" value={json} onChange={e => setJson(e.target.value)} spellCheck={false} placeholder="Вставьте JSON диалога (format: «pit-dialog») или обёртку с полем pitDialog" aria-label="JSON диалога" />}
        </div>
      </div>
    </div>,
    document.body,
  )
}
