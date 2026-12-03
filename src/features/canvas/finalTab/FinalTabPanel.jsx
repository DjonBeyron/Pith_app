import { useCallback, useEffect, useMemo, useState } from 'react'
import { createPortal } from 'react-dom'
import FinalCanvas from './FinalCanvas.jsx'
import FinalReview from './FinalReview.jsx'
import FinalRules from './FinalRules.jsx'
import SendLogButton from '../../../shared/ui/SendLogButton.jsx'
import { sendLogs } from '../../../shared/lib/logUpload.js'
import DialogVoiceBlock from '../../admin/speech/DialogVoiceBlock.jsx'
import { MIKAFE_EASY as MIKAFE } from '../../dialog/engine/mikafeEasy.js'
import { parseDialogJson } from '../../dialog/dialogImport.js'
import { savePitDialog } from '../../dialog/dialogApi.js'
import { loadDialogVoice } from '../../dialog/dialogVoiceStore.js'
import { loadCurricula } from '../../../shared/lib/curriculaApi.js'
import { loadScript } from '../../../shared/lib/lessonsApi.js'
import '../../../styles/canvas/final-tab.css'

const snap = (d, v) => (d ? stable({ ...d, voice: v }) : '') // отпечаток «диалог + озвучка»: так он и пишется в урок
const stable = x => JSON.stringify(x, (k, v) => (v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.keys(v).sort().map(n => [n, v[n]])) : v))

const TABS = [['canvas', 'Холст'], ['review', 'Разбор'], ['voice', 'Озвучка'], ['json', 'JSON'], ['rules', 'Правила']]

// Вкладка «Финал» канваса — полноэкранная, как «Разбор урока» (владелец 2026-12-03: «не отдельным окном, а полноценной вкладкой»). Финал модуля = диалог Пита (lessons.script.pitDialog).
// Сверху одна строка: «← Граф», модуль, режимы «Холст / Разбор / Озвучка / JSON», импорт / экспорт, запись в финал. Режим занимает весь остальной экран.
// Источник правды — JSON диалога: холст правит его, разбор, озвучка и вкладка JSON показывают то же самое. Запись меняет только script.pitDialog (чат-ноды финала не трогаются).
// Открыли в канвасе урок-финал модуля — вкладка открывается сама с его диалогом (moduleId, см. useFinalModule.js).
export default function FinalTabPanel({ onClose, moduleId = null }) {
  const [mods, setMods] = useState([])
  const [modId, setModId] = useState('')
  const [json, setJson] = useState('')
  const [voice, setVoice] = useState({})
  const [note, setNote] = useState('')
  const [saved, setSaved] = useState('') // что сейчас лежит в финале на сервере (отпечаток): отличается от экрана — на «Записать в финал» мигает точка
  const [tab, setTab] = useState('canvas')
  const mod = mods.find(m => m.id === modId) ?? null
  const finalId = mod?.lesson_ids?.at(-1) ?? null
  const parsed = useMemo(() => parseDialogJson(json), [json])
  const dialog = parsed.dialog

  const loadFinal = useCallback(async (list, id) => {
    setModId(id); setNote(''); setSaved('')
    const fin = list.find(m => m.id === id)?.lesson_ids?.at(-1)
    if (!fin) return
    try {
      const raw = await loadScript(fin)
      const d = raw?.script?.pitDialog ?? null
      setJson(d ? JSON.stringify(d, null, 2) : ''); setSaved(snap(d, d?.voice ?? {}))
      setNote(d ? 'Загружен диалог из финала модуля' : 'В финале этого модуля диалога нет (там чат-урок) — загрузите JSON или образец')
    } catch (e) { setNote(`Не получилось загрузить финал: ${e?.message ?? e}`) }
  }, [])
  useEffect(() => { // список модулей; открыли из урока-финала (moduleId) — его диалог грузится сразу
    loadCurricula().then(rows => { const list = rows.filter(r => (r.lesson_ids ?? []).length > 1); setMods(list); if (moduleId) loadFinal(list, moduleId) }).catch(() => {})
  }, [moduleId, loadFinal])
  useEffect(() => { // озвучка выбранного диалога: вшитая в диалог + свежая из настроек приложения (она главнее)
    let live = true
    if (!dialog) return undefined
    loadDialogVoice(dialog).then(m => { if (live) setVoice({ ...(dialog.voice ?? {}), ...m }) })
    return () => { live = false }
  }, [dialog?.id]) // eslint-disable-line react-hooks/exhaustive-deps

  const setDialog = d => setJson(JSON.stringify(d, null, 2)) // правка с холста: JSON — единственный источник
  // «📤 Замечание»: слова владельца о финале (и сам диалог файлом) уходят в GitHub, ветка logs — по ним правится диалог и свод правил (FinalRules.jsx)
  const sendNote = (comment, opts) => sendLogs({ comment, ...opts, journal: { name: `pithy-final-${dialog?.id ?? 'empty'}.json`, text: json || '(диалога нет)' }, debugLines: [], last: null })
  const download = () => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify({ ...dialog, voice }, null, 2)], { type: 'application/json' })); a.download = `${dialog.id ?? 'final'}.pit-dialog.json`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000) }
  async function save(remove) {
    if (!finalId) return
    const what = remove ? 'УБРАТЬ диалог из финала' : 'ЗАПИСАТЬ диалог в финал'
    if (!window.confirm(`${what} модуля «${mod.title}»? Игроки этого модуля увидят ${remove ? 'обычный чат-финал' : 'диалог вместо чат-финала'}.`)) return
    try { await savePitDialog(finalId, remove ? null : { ...dialog, voice }); setSaved(remove ? '' : snap(dialog, voice)); setNote(remove ? 'Убрано: финал снова чат-урок' : 'Записано: финал модуля теперь диалог') } catch (e) { setNote(`Не получилось: ${e?.message ?? e}`) }
  }
  const onFile = async e => { const f = e.target.files?.[0]; if (f) { setJson(await f.text()); setNote(`Загружен файл «${f.name}»`); e.target.value = '' } }
  const dirty = !!finalId && !!dialog && snap(dialog, voice) !== saved // как точка на «Сохранить» у обычного урока: есть что отправить на сервер
  const errors = parsed.problems.filter(p => p.level === 'error').length
  const warns = parsed.problems.length - errors
  const empty = <p className="ftEmpty">Диалога нет: выберите модуль, возьмите образец «Микафе» или импортируйте .json.</p>

  return createPortal(
    <div className="ftPage" role="region" aria-label="Финал модуля — диалог Пита">
      <div className="ftTop">
        <button type="button" className="ftBack" onClick={onClose}>← Граф</button>
        <span className="ftTitle">Финал</span>
        <select className="ftSel" value={modId} onChange={e => loadFinal(mods, e.target.value)} aria-label="Модуль">
          <option value="">— финал какого модуля —</option>
          {mods.map(m => <option key={m.id} value={m.id}>{m.title || m.id}</option>)}
        </select>
        <div className="ftTabs" role="tablist">
          {TABS.map(([k, t]) => <button type="button" key={k} role="tab" aria-selected={tab === k} className={tab === k ? 'is-on' : ''} onClick={() => setTab(k)}>{t}</button>)}
        </div>
        {dialog && <button type="button" className={`ftCheck${errors ? ' is-err' : warns ? ' is-warn' : ''}`} onClick={() => setTab('review')} title="Проверка диалога — подробности в «Разборе»">{errors ? `Ошибок: ${errors}` : warns ? `Замечаний: ${warns}` : 'Проверка чиста'}</button>}
        <span className="ftSpacer" />
        <SendLogButton className="ftBtn" label="📤 Замечание" prefill={`[финал${dialog?.id ? ` ${dialog.id}` : ''}]`} send={sendNote} onResult={setNote} data-testid="final-send-note" />
        <button type="button" className="ftBtn" onClick={() => { setJson(JSON.stringify(MIKAFE, null, 2)); setNote('Загружен образец «Микафе»') }}>Образец «Микафе»</button>
        <label className="ftBtn">Импорт .json…<input type="file" accept=".json,application/json" onChange={onFile} hidden /></label>
        <button type="button" className="ftBtn" disabled={!dialog} onClick={download}>Экспорт .json</button>
        <button type="button" className={`ftBtn ftBtn--go${dirty ? ' is-dirty' : ''}`} disabled={!finalId || !dialog || errors > 0} onClick={() => save(false)} title={dirty ? 'Есть изменения, которых нет в финале модуля' : 'В финале модуля лежит то же самое'} data-testid="final-save">Записать в финал{dirty && <i className="ftDot" aria-label="не записано" />}</button>
        <button type="button" className="ftBtn" disabled={!finalId} onClick={() => save(true)}>Убрать из финала</button>
      </div>
      {(note || parsed.error) && <p className={`ftNote${parsed.error ? ' ftNote--err' : ''}`} role="status">{parsed.error ?? note}</p>}
      <div className="ftMain">
        {tab === 'canvas' && (dialog ? <FinalCanvas dialog={dialog} voice={voice} onChange={setDialog} /> : empty)}
        {tab === 'review' && (dialog ? <FinalReview dialog={dialog} voice={voice} onChange={setDialog} /> : empty)}
        {tab === 'voice' && (dialog ? <div className="ftPad"><DialogVoiceBlock dialog={dialog} voice={voice} onVoice={setVoice} /></div> : empty)}
        {tab === 'rules' && <FinalRules />}
        {tab === 'json' && <textarea className="ftJson" value={json} onChange={e => setJson(e.target.value)} spellCheck={false} placeholder="Вставьте JSON диалога (format: «pit-dialog») или обёртку с полем pitDialog" aria-label="JSON диалога" />}
      </div>
    </div>,
    document.body,
  )
}
