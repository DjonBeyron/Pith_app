import { useEffect, useRef, useState } from 'react'
import { getCatLines } from '../../../shared/api/catLinesApi.js'
import { normalizeLines, MAX_LINE_CHARS } from '../../player/modules/rotate-phone/wordLaneCatLines.js'
import { lineVoiced } from '../../rehearsal/rehearsalLines.js'
import { voicePitLines } from '../../rehearsal/rehearsalVoice.js'
import { saveLineText } from '../../admin/speech/raceLineText.js'
import { DRILL_LINES } from '../../pitrace/drill/raceDrillLines.js'
import { drillOf } from './dialogDrill.js'
import { playUrl } from './drillPlay.js'

// Редактор финала → озвучка → «Репетиция заказа — реплики Пита» (владелец 2026-12-08: «не детектятся диалоги с объявлением последнего этапа; реплики Пита от игры в настройках финала
// не увидеть и не переозвучить; всё нужное не должно зависеть от основной игры»). Все реплики разминки — свои (drill_*: старт, объявления этапов, итог и копии коротких реплик игры):
// текст правится, каждая слушается и переозвучивается здесь, обычную игру это не трогает (pitrace/drill/raceDrillLines.js).
export default function DrillLinesRow({ dialog, deps = {}, allTick = 0, onAllDone = null }) { // allTick — «озвучить всю репетицию» (DrillVoice.jsx): растёт — озвучиваем недостающее, потом onAllDone
  const d = { load: () => getCatLines({ fresh: true }), voice: voicePitLines, save: saveLineText, ...deps }
  const [lines, setLines] = useState(() => (deps.lines ? normalizeLines(deps.lines) : null)) // deps.lines — готовые настройки (тест)
  const [busy, setBusy] = useState('')
  const [err, setErr] = useState('')
  const [draft, setDraft] = useState({})
  const reload = () => Promise.resolve(d.load()).then(r => setLines(normalizeLines(r))).catch(() => setLines(normalizeLines(null)))
  useEffect(() => { reload() }, []) // eslint-disable-line react-hooks/exhaustive-deps -- один раз при открытии блока
  const fresh = useRef(null)
  useEffect(() => { fresh.current = lines ? { voice, ids: () => DRILL_LINES.filter(l => !lineVoiced(l.id, lines[l.id])).map(l => l.id) } : null })
  useEffect(() => { if (!allTick) return; const f = fresh.current; Promise.resolve(f ? f.voice(f.ids()) : null).finally(() => onAllDone?.()) }, [allTick]) // eslint-disable-line react-hooks/exhaustive-deps -- только по сигналу общей кнопки
  if (!drillOf(dialog) || !lines) return null
  const has = id => lineVoiced(id, lines[id])
  const noOwn = DRILL_LINES.filter(l => !has(l.id))
  async function voice(ids) {
    if (!ids.length) return
    setErr(''); setBusy(ids.length === 1 ? ids[0] : 'all')
    try { const r = await d.voice({ ids, onStep: id => setBusy(id) }); const f = Object.entries(r.failed ?? {}); if (f.length) setErr(f.map(([id, e]) => `${id}: ${e}`).join('; ')) } catch (e) { setErr(e?.message ?? String(e)) }
    await reload(); setBusy('')
  }
  async function saveText(id) {
    setErr(''); setBusy(id)
    try { setLines(await d.save(id, draft[id])); setDraft(x => { const n = { ...x }; delete n[id]; return n }) } catch (e) { setErr(e?.message ?? String(e)) }
    setBusy('')
  }
  return (
    <div className="dvrBox" data-testid="drill-lines">
      <h4 className="aspH">Репетиция заказа — реплики Пита</h4>
      <p className="aspHint">Все реплики Пита в разминке свои: {DRILL_LINES.length - noOwn.length} из {DRILL_LINES.length} озвучено. Текст и озвучка здесь не меняют обычную «Встряхнём память», а её правки не меняют разминку. Неозвученное объявление показывается подписью; неозвученная короткая реплика (похвала и т. п.) пока звучит записью из игры.</p>
      {DRILL_LINES.map(l => {
        const cur = lines[l.id], text = draft[l.id] ?? cur.text, changed = draft[l.id] != null && draft[l.id].trim() !== cur.text
        return (
          <div key={l.id} className="dlrRow" data-testid={`drill-line-${l.id}`}>
            <span className="dlrWhen">{has(l.id) ? '✓' : '⚠'} {l.when}{!has(l.id) && l.copy && lines[l.instead[0]]?.url ? ' · пока звучит запись из игры' : ''}</span>
            <textarea rows={2} maxLength={MAX_LINE_CHARS} value={text} aria-label={l.when} onChange={e => setDraft(x => ({ ...x, [l.id]: e.target.value }))} />
            <div className="aspRow">
              {changed && <button type="button" className="aspSay" disabled={!!busy} onClick={() => saveText(l.id)}>Сохранить текст</button>}
              {(cur.url || (l.copy && lines[l.instead[0]]?.url)) && <button type="button" className="aspChip" onClick={() => playUrl(cur.url || lines[l.instead[0]].url)}>▶ слушать{cur.url ? '' : ' (запись игры)'}</button>}
              <button type="button" className={has(l.id) ? 'aspChip' : 'aspSay'} disabled={!!busy || changed} onClick={() => voice([l.id])}>{busy === l.id ? 'Озвучиваю…' : has(l.id) ? 'Переозвучить' : '🎙 Озвучить'}</button>
            </div>
          </div>
        )
      })}
      <div className="aspRow">
        <button type="button" className={noOwn.length ? 'aspSay' : 'aspChip'} disabled={!!busy || !noOwn.length} onClick={() => voice(noOwn.map(l => l.id))} data-testid="drill-lines-all">{busy ? 'Озвучиваю…' : `🎙 Озвучить все недостающие (${noOwn.length})`}</button>
        <button type="button" className="aspChip" disabled={!!busy} onClick={() => { if (window.confirm(`Переозвучить заново все реплики разминки (${DRILL_LINES.length})?`)) voice(DRILL_LINES.map(l => l.id)) }}>Переозвучить все ({DRILL_LINES.length})</button>
      </div>
      {err && <p className="aspHint aspErr" role="alert">{err}</p>}
    </div>
  )
}
