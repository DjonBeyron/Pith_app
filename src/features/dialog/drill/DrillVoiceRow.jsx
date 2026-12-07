import { useEffect, useMemo, useState } from 'react'
import { listWordAudio, cachedWordAudio, subscribeWordAudio } from '../../../shared/lib/wordAudio/wordAudioApi.js'
import { generateWordAudio } from '../../../shared/lib/wordAudio/wordAudioGenerate.js'
import { normalizePlan } from '../../rehearsal/rehearsalPlan.js'
import { drillOf, drillPlan, drillVoiceRows } from './dialogDrill.js'
import ProgressLine from '../../../shared/ui/ProgressLine.jsx'

// Редактор финала → озвучка: «Репетиция заказа» — игра «Встряхнём память». Пит в ней говорит из общей библиотеки слов (word_audio): перевод слова перед пилюлей (ru:…), английские слова
// (и каждое слово фраз), смысл фразы перед «Скажи» (ru:…), фразу целиком (phrase:…). Без записи он молчит. Блок показывает, чего не хватает, и озвучивает недостающее тем же путём,
// что таблица «Озвучка Пита» (generateWordAudio → R2 → библиотека слов). Реплики самой игры («Начинаем!», «Да, это оно») общие для всех игр — они в Админ → «Голос» → «Встряхнём память».
const KIND = { en: 'слова', ru: 'переводы и смыслы', whole: 'фразы целиком' }
export default function DrillVoiceRow({ dialog, generate = generateWordAudio }) {
  const drill = useMemo(() => drillOf(dialog), [dialog])
  const [lib, setLib] = useState(() => cachedWordAudio())
  const [busy, setBusy] = useState(null) // { text, done, total } — ход озвучки
  const [errs, setErrs] = useState([])
  useEffect(() => { listWordAudio().then(setLib).catch(() => {}); return subscribeWordAudio(setLib) }, [])
  const rows = useMemo(() => drillVoiceRows(normalizePlan(drillPlan(dialog))).map(r => ({ ...r, has: !!lib?.get(r.key)?.url })), [dialog, lib])
  if (!drill) return <div className="dvrBox" data-testid="drill-voice"><h4 className="aspH">Репетиция заказа</h4><p className="aspHint">В этом диалоге репетиции нет. Добавьте её: «Разбор» → блок «Репетиция заказа» → «Добавить репетицию из образца».</p></div>
  const missing = rows.filter(r => !r.has)
  async function voice(all) { // all — переозвучить заново все куски (замена записей в общей библиотеке слов)
    if (all && !window.confirm(`Переозвучить заново всё для репетиции (${rows.length})? Записи этих слов и переводов в общей библиотеке заменятся.`)) return
    const todo = all ? rows : missing
    const failed = []
    let n = 0
    for (const r of todo) { setBusy({ text: r.text, done: n++, total: todo.length }); try { await generate(r.key, r.text) } catch (e) { failed.push(`«${r.text}»: ${e?.message ?? e}`) } }
    setBusy(null); setErrs(failed)
  }
  return (
    <div className="dvrBox" data-testid="drill-voice">
      <h4 className="aspH">Репетиция заказа — что говорит Пит в игре</h4>
      <p className="aspHint">Записей: {rows.length}, озвучено: {rows.length - missing.length}. {Object.keys(KIND).map(k => `${KIND[k]} — ${rows.filter(r => r.kind === k && r.has).length} из ${rows.filter(r => r.kind === k).length}`).join('; ')}. Голос — Пита.</p>
      {missing.length > 0 && <p className="aspHint aspErr" data-testid="drill-voice-missing">Нет озвучки (Пит промолчит): {missing.map(r => r.text).join(', ')}</p>}
      <div className="aspRow"><button type="button" className={missing.length ? 'aspSay' : 'aspChip'} disabled={!!busy} onClick={() => voice(!missing.length)} data-testid="drill-voice-btn">{busy ? 'Озвучиваю…' : missing.length ? `🎙 Озвучить репетицию (${missing.length})` : `Переозвучить репетицию заново (${rows.length})`}</button></div>
      {busy && <ProgressLine done={busy.done} total={busy.total} text={busy.text} unit="записей" />}
      {errs.length > 0 && <ul className="aspHint" role="alert">{errs.map(e => <li key={e} className="aspErr">{e}</li>)}</ul>}
    </div>
  )
}
