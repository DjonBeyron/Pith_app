import { useCallback, useEffect, useMemo, useState } from 'react'
import { loadPlanDeps } from '../../pitrace/plan/racePlanSources.js'
import { getAppSetting, saveAppSetting } from '../../../shared/api/appSettingsApi.js'
import { LADDER_KEY } from '../../pitrace/intro/introLadder.js'
import { useLadderVoice } from './useLadderVoice.js'
import { useCefr } from './cefr/useCefr.js'
import { presetRows, fillRows } from './ladderPreset.js'
import { poolWithDict, rowsWithDict, viewWithDict } from './ladderLevels.js'
import { EMPTY_SETTING, ladderPool, ladderNow, rowsOfSetting, rowsOfAuto, settingOfRows, checkRows, viewRows, isDirty } from './ladderForm.js'

// Состояние формы «Лесенка первой игры»: загрузка тех же данных, из которых лесенку собирает игра (racePlanSources.loadPlanDeps +
// настройка app_settings.intro_ladder), черновик правок, сохранение. Несохранённый черновик переживает уход с вкладки админки
// (sessionStorage) — правки не теряются молча; закрытие страницы с черновиком браузер переспрашивает.
const DRAFT_KEY = 'pithy_admin_ladder_draft'
const readDraft = () => { try { const v = JSON.parse(sessionStorage.getItem(DRAFT_KEY) ?? 'null'); return Array.isArray(v) ? rowsOfSetting(v) : null } catch { return null } }
const writeDraft = rows => { try { if (rows) sessionStorage.setItem(DRAFT_KEY, JSON.stringify(rows)); else sessionStorage.removeItem(DRAFT_KEY) } catch { /* хранилище недоступно */ } }

export function useLadderForm({ loadDeps = () => loadPlanDeps({ force: true }), loadSetting = () => getAppSetting(LADDER_KEY), save = v => saveAppSetting(LADDER_KEY, v), ask = text => window.confirm(text), generate, loadDict } = {}) {
  const [data, setData] = useState(null) // null — загрузка; { deps, setting } | { error }
  const voice = useLadderVoice(generate ? { generate } : undefined) // озвучка своих слов; voice.lib — свежая библиотека после каждой записи
  const cefr = useCefr(loadDict) // словарь уровней (подсказки); null — ещё грузится или недоступен
  const [rows, setRows] = useState([])
  const [editing, setEditing] = useState(false)
  const [restored, setRestored] = useState(false) // строки подняты из несохранённого черновика
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState(null) // { kind: 'ok' | 'err', text }
  const [tick, setTick] = useState(0)

  useEffect(() => {
    let live = true
    Promise.all([loadDeps(), loadSetting()])
      .then(([deps, setting]) => {
        if (!live) return
        const saved = rowsOfSetting(setting), draft = readDraft()
        setData({ deps, setting })
        setRows(draft ?? saved)
        setRestored(!!draft && isDirty(draft, saved))
        setEditing(!!draft || saved.length > 0)
      })
      .catch(e => { if (live) setData({ error: e?.message || String(e) }) })
    return () => { live = false }
  }, [tick]) // eslint-disable-line react-hooks/exhaustive-deps -- загрузчики задаются один раз (в тестах — свои)

  const deps = useMemo(() => (data?.deps ? { ...data.deps, wordAudio: voice.lib ?? data.deps.wordAudio } : null), [data, voice.lib])
  const pool = useMemo(() => (deps ? poolWithDict(ladderPool(deps), cefr) : []), [deps, cefr])
  const now = useMemo(() => (deps ? ladderNow(deps, data.setting, pool) : null), [deps, data, pool])
  const saved = useMemo(() => rowsOfSetting(data?.setting), [data])
  const dirty = editing && isDirty(rows, saved)
  const check = useMemo(() => checkRows(rows, pool, deps?.wordAudio), [rows, pool, deps])
  const view = useMemo(() => viewWithDict(viewRows(rows, pool, deps?.wordAudio), cefr), [rows, pool, deps, cefr])

  useEffect(() => { if (data?.deps) writeDraft(dirty ? rows : null) }, [rows, dirty, data])
  useEffect(() => {
    if (!dirty) return undefined
    const h = e => { e.preventDefault(); e.returnValue = '' }
    window.addEventListener('beforeunload', h)
    return () => window.removeEventListener('beforeunload', h)
  }, [dirty])

  const edit = useCallback(fn => { setMsg(null); setRows(fn) }, [])
  const sure = text => !dirty || ask(text)

  function takeAuto() {
    if (!sure('Заменить список автоподбором? Несохранённые правки пропадут.')) return
    setMsg(null); setRows(rowsWithDict(rowsOfAuto(deps), cefr)); setEditing(true); setRestored(false)
  }
  function startEmpty() { setMsg(null); setRows([]); setEditing(true) }
  function takePreset() {
    if (!sure('Заменить список готовым набором? Несохранённые правки пропадут.')) return
    setMsg(null); setRows(presetRows()); setEditing(true); setRestored(false)
  }
  function fill() { setMsg(null); setRows(r => fillRows(r)); setEditing(true) } // «Дополнить до 15 слов»: свои слова на месте, добор из готового набора
  function reload() {
    if (!sure('Загрузить заново? Несохранённые правки пропадут.')) return
    writeDraft(null); setMsg(null); setData(null); setTick(t => t + 1)
  }
  async function write(value, okText) {
    setBusy(true); setMsg(null)
    try {
      await save(value)
      writeDraft(null)
      setData(d => ({ ...d, setting: value }))
      setRestored(false)
      setMsg({ kind: 'ok', text: okText })
      return true
    } catch (e) { setMsg({ kind: 'err', text: `Не сохранилось: ${e?.message || 'ошибка сети'}. Правки на месте — попробуй ещё раз.` }); return false } finally { setBusy(false) }
  }
  const saveRows = () => (check.block ? Promise.resolve(false) : write(settingOfRows(rows), 'Сохранено. Новые игроки пойдут по этой лесенке.'))
  async function resetToAuto() {
    if (!ask('Убрать свою лесенку? Игра снова будет подбирать слова сама.')) return
    if (await write(EMPTY_SETTING, 'Своя лесенка убрана — игра подбирает слова сама.')) { setRows([]); setEditing(false) }
  }

  return { loading: data === null, error: data?.error ?? null, voice, cefr, now, pool, rows, view, check, editing, dirty, restored, busy, msg, edit, takeAuto, startEmpty, takePreset, fill, reload, saveRows, resetToAuto, hasSaved: saved.length > 0 }
}
