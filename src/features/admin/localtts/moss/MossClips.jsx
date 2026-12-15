import { useEffect, useState } from 'react'
import { getSet, editClip, clipUrl, mins } from '../../../../shared/lib/localTts/mossControl.js'
import MossClipsBulk from './MossClipsBulk.jsx'

const PAGE = 15

// «Дообучение» → шаг 2 «Проверка фраз»: послушать фразу, поправить текст слово в слово (сохраняется, когда уходишь из поля) или выключить фразу («не брать»): шум, смех, обрезанное слово, чужой голос.
// Фразы — страницами по 15; фильтр «только сомнительные» показывает короткие и очень длинные (там резка ошибается чаще).
export default function MossClips({ name, refresh }) {
  const [clips, setClips] = useState(null)
  const [page, setPage] = useState(0)
  const [odd, setOdd] = useState(false)
  const [msg, setMsg] = useState('')
  const [rev, setRev] = useState(0) // после удаления пачкой список перечитывается с сервера
  useEffect(() => { let live = true; getSet(name).then(d => live && setClips(d.clips ?? [])).catch(e => live && setMsg(`Не получилось открыть набор: ${e.message}`)); return () => { live = false } }, [name, rev])
  if (!clips) return <section className="aspBlock"><p className="aspHint">{msg || 'Открываю набор…'}</p></section>
  const patch = async (c, p) => {
    setClips(list => list.map(x => (x.id === c.id ? { ...x, ...p } : x)))
    try { await editClip(name, c.id, p); setMsg(''); refresh() } catch (e) { setMsg(`Не сохранилось: ${e.message}`) }
  }
  const shown = odd ? clips.filter(c => c.seconds < 2.5 || c.seconds > 11 || !c.text.trim()) : clips
  const pages = Math.max(1, Math.ceil(shown.length / PAGE)), at = Math.min(page, pages - 1)
  const live = clips.filter(c => !c.skip && c.text.trim())
  return (
    <section className="aspBlock" data-testid="moss-clips">
      <h3 className="aspH">2. Проверка фраз набора «{name}»</h3>
      <p className="aspHint">В обучение пойдёт {live.length} из {clips.length} фраз, {mins(live.reduce((s, c) => s + c.seconds, 0))}. Послушайте и поправьте текст там, где распознавание ошиблось; плохие фразы выключайте.</p>
      <div className="aspRow">
        <label className="aspLabelInline"><input type="checkbox" checked={odd} onChange={e => { setOdd(e.target.checked); setPage(0) }} /> только сомнительные (короткие, длинные, без текста)</label>
        <button type="button" className="aspChip" disabled={at === 0} onClick={() => setPage(at - 1)}>←</button>
        <span className="aspHint">стр. {at + 1} из {pages}</span>
        <button type="button" className="aspChip" disabled={at >= pages - 1} onClick={() => setPage(at + 1)}>→</button>
      </div>
      <MossClipsBulk name={name} clips={clips} onDone={() => { setPage(0); setRev(n => n + 1); refresh() }} />
      {shown.slice(at * PAGE, at * PAGE + PAGE).map(c => (
        <div key={c.id} className={c.skip ? 'mossClip mossClipOff' : 'mossClip'} data-testid={`moss-clip-${c.id}`}>
          <div className="mossClipHead"><b>{c.id}</b><span className="aspHint">{c.seconds} с</span><audio controls preload="none" src={clipUrl(name, c.id)} />
            <label className="aspLabelInline"><input type="checkbox" checked={c.skip} onChange={e => patch(c, { skip: e.target.checked })} /> не брать</label></div>
          <textarea className="aspInput" rows={2} defaultValue={c.text} disabled={c.skip} onBlur={e => e.target.value.trim() !== c.text && patch(c, { text: e.target.value.trim() })} aria-label={`Текст фразы ${c.id}`} />
        </div>
      ))}
      {shown.length === 0 && <p className="aspHint">Таких фраз нет.</p>}
      {msg && <p className="aspHint aspBad" role="alert">{msg}</p>}
    </section>
  )
}
