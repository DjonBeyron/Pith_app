import { useEffect, useMemo, useState } from 'react'
import { listWordAudio, cachedWordAudio, subscribeWordAudio } from '../../../shared/lib/wordAudio/wordAudioApi.js'
import { generateWordAudio } from '../../../shared/lib/wordAudio/wordAudioGenerate.js'
import { chunkRows } from '../../admin/speech/gameTestRows.js'
import { drillOf } from './dialogDrill.js'
import ProgressLine from '../../../shared/ui/ProgressLine.jsx'

// Редактор финала → озвучка: «Репетиция заказа». Диктор игры говорит куски из общей библиотеки слов (word_audio) — у каждого куска свой файл; без файла пилюля едет молча.
// Строка показывает, сколько кусков уже озвучено, и озвучивает недостающие тем же путём, что «Тест игры» (generateWordAudio: ElevenLabs → R2 → библиотека слов).
export default function DrillVoiceRow({ dialog, generate = generateWordAudio }) {
  const drill = useMemo(() => drillOf(dialog), [dialog])
  const [lib, setLib] = useState(() => cachedWordAudio())
  const [busy, setBusy] = useState(null) // { text, done, total } — ход озвучки
  const [errs, setErrs] = useState([])
  useEffect(() => { listWordAudio().then(setLib).catch(() => {}); return subscribeWordAudio(setLib) }, [])
  const rows = useMemo(() => { const seen = new Set(); return (drill?.items ?? []).flatMap(it => chunkRows(it.en, lib)).filter(r => r.key && !seen.has(r.key) && seen.add(r.key)) }, [drill, lib])
  if (!drill) return null
  const missing = rows.filter(r => !r.has)
  async function voice() {
    const failed = []
    let n = 0
    for (const r of missing) { setBusy({ text: r.text, done: n++, total: missing.length }); try { await generate(r.key, r.text) } catch (e) { failed.push(`«${r.text}»: ${e?.message ?? e}`) } }
    setBusy(null); setErrs(failed)
  }
  return (
    <div data-testid="drill-voice">
      <p className="aspHint"><b>Репетиция заказа.</b> Кусков для диктора: {rows.length}, озвучено: {rows.length - missing.length}.{missing.length ? ` Нет озвучки: ${missing.map(r => r.text).join(', ')}` : ' Всё озвучено'}</p>
      {missing.length > 0 && <div className="aspRow"><button type="button" className="aspSay" disabled={!!busy} onClick={voice} data-testid="drill-voice-btn">{busy ? 'Озвучиваю…' : `🎙 Озвучить репетицию (${missing.length})`}</button></div>}
      {busy && <ProgressLine done={busy.done} total={busy.total} text={busy.text} unit="кусков" />}
      {errs.length > 0 && <ul className="aspHint" role="alert">{errs.map(e => <li key={e} className="aspErr">{e}</li>)}</ul>}
    </div>
  )
}
