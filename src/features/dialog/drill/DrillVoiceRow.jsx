import { useEffect, useMemo, useRef, useState } from 'react'
import { listWordAudio, cachedWordAudio, subscribeWordAudio } from '../../../shared/lib/wordAudio/wordAudioApi.js'
import { generateWordAudio } from '../../../shared/lib/wordAudio/wordAudioGenerate.js'
import { normalizePlan } from '../../rehearsal/rehearsalPlan.js'
import { drillOf, drillPlan, drillVoiceRows } from './dialogDrill.js'
import { playUrl } from './drillPlay.js'
import ProgressLine from '../../../shared/ui/ProgressLine.jsx'

// Редактор финала → озвучка: «Репетиция заказа» — игра «Встряхнём память». Пит в ней говорит из общей библиотеки слов (word_audio): перевод слова перед пилюлей (ru:…), английские слова
// (и каждое слово фраз), смысл фразы перед «Скажи» (ru:…), фразу целиком (phrase:…). Без записи он молчит. Блок показывает КАЖДУЮ запись: слушать, озвучить / переозвучить отдельно
// (владелец 2026-12-08: «всё отдельно нельзя озвучить… везде должно быть можно прослушать результат»), и кнопку на всё недостающее (generateWordAudio → R2 → библиотека слов).
// Реплики Пита в разминке (объявления этапов, похвала) — соседний блок DrillLinesRow.jsx. allTick — «озвучить всю репетицию» из общего блока (DrillVoice.jsx): растёт — озвучиваем недостающее, потом onAllDone.
const KIND = { en: 'слова', ru: 'переводы и смыслы', whole: 'фразы целиком' }
export default function DrillVoiceRow({ dialog, generate = generateWordAudio, allTick = 0, onAllDone = null }) {
  const drill = useMemo(() => drillOf(dialog), [dialog])
  const [lib, setLib] = useState(() => cachedWordAudio())
  const [busy, setBusy] = useState(null) // { text, done, total, key } — ход озвучки
  const [errs, setErrs] = useState([])
  useEffect(() => { listWordAudio().then(setLib).catch(() => {}); return subscribeWordAudio(setLib) }, [])
  const rows = useMemo(() => drillVoiceRows(normalizePlan(drillPlan(dialog))).map(r => ({ ...r, url: lib?.get(r.key)?.url ?? null })), [dialog, lib])
  const missing = rows.filter(r => !r.url)
  async function run(todo) {
    const failed = []
    let n = 0
    for (const r of todo) { setBusy({ text: r.text, key: r.key, done: n++, total: todo.length }); try { await generate(r.key, r.text) } catch (e) { failed.push(`«${r.text}»: ${e?.message ?? e}`) } }
    setBusy(null); setErrs(failed)
  }
  const fresh = useRef(null)
  useEffect(() => { fresh.current = { run, missing } })
  useEffect(() => { if (!allTick || !drill) return; fresh.current.run(fresh.current.missing).finally(() => onAllDone?.()) }, [allTick]) // eslint-disable-line react-hooks/exhaustive-deps -- только по сигналу общей кнопки
  if (!drill) return <div className="dvrBox" data-testid="drill-voice"><h4 className="aspH">Репетиция заказа</h4><p className="aspHint">В этом диалоге репетиции нет. Добавьте её: «Разбор» → блок «Репетиция заказа» → «Добавить репетицию из образца».</p></div>
  const voiceAll = again => { if (again && !window.confirm(`Переозвучить заново всё для репетиции (${rows.length})? Записи этих слов и переводов в общей библиотеке заменятся.`)) return; run(again ? rows : missing) }
  return (
    <div className="dvrBox" data-testid="drill-voice">
      <h4 className="aspH">Репетиция заказа — слова, смыслы и фразы голосом Пита</h4>
      <p className="aspHint">Записей: {rows.length}, озвучено: {rows.length - missing.length}. {Object.keys(KIND).map(k => `${KIND[k]} — ${rows.filter(r => r.kind === k && r.url).length} из ${rows.filter(r => r.kind === k).length}`).join('; ')}.</p>
      <div className="aspRow">
        <button type="button" className={missing.length ? 'aspSay' : 'aspChip'} disabled={!!busy || !missing.length} onClick={() => voiceAll(false)} data-testid="drill-voice-btn">{busy ? 'Озвучиваю…' : `🎙 Озвучить недостающие (${missing.length})`}</button>
        <button type="button" className="aspChip" disabled={!!busy} onClick={() => voiceAll(true)}>Переозвучить всё ({rows.length})</button>
      </div>
      {busy && <ProgressLine done={busy.done} total={busy.total} text={busy.text} unit="записей" />}
      <details open={missing.length > 0}>
        <summary className="aspHint">Все записи по одной: слушать и озвучить</summary>
        {Object.keys(KIND).map(k => (
          <ul key={k} className="dvrList" aria-label={KIND[k]}>
            {rows.filter(r => r.kind === k).map(r => (
              <li key={r.key} data-testid={`drill-voice-row-${r.key}`}>
                <span className={r.url ? '' : 'aspErr'}>{r.url ? '✓' : '⚠'} {r.text}</span>
                <button type="button" className="aspChip" disabled={!r.url} onClick={() => playUrl(r.url)} aria-label={`Слушать: ${r.text}`}>▶</button>
                <button type="button" className={r.url ? 'aspChip' : 'aspSay'} disabled={!!busy} onClick={() => run([r])}>{busy?.key === r.key ? '…' : r.url ? '↻' : '🎙'}</button>
              </li>
            ))}
          </ul>
        ))}
      </details>
      {errs.length > 0 && <ul className="aspHint" role="alert">{errs.map(e => <li key={e} className="aspErr">{e}</li>)}</ul>}
    </div>
  )
}
