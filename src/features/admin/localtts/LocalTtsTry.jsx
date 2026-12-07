import { useEffect, useState } from 'react'
import { generateSpeechLocal } from '../../../shared/lib/localTtsApi.js'

// Вкладка «Озвучка ПК» → «Проба»: сказать свою фразу выбранным голосом и послушать — до того, как озвучивать уроки. Показывает, сколько секунд ушло и сколько слов получили тайминг.
export default function LocalTtsTry({ voices }) {
  const [text, setText] = useState('Привет! Сегодня закажем пиццу. I would like a large pizza, please.')
  const [code, setCode] = useState('')
  const [busy, setBusy] = useState(false)
  const [out, setOut] = useState(null) // { url, info } | { error }
  useEffect(() => () => { if (out?.url) URL.revokeObjectURL(out.url) }, [out])
  const pick = code || voices[0]?.code || ''
  const say = async () => {
    setBusy(true); const t0 = Date.now()
    try { const { file, wordTimings } = await generateSpeechLocal(text.trim(), { localVoice: pick }); setOut({ url: URL.createObjectURL(file), info: `Готово за ${((Date.now() - t0) / 1000).toFixed(1)} с · слов с таймингом: ${wordTimings.length}` }) } catch (e) { setOut({ error: e.message }) }
    setBusy(false)
  }
  return (
    <section className="aspBlock" data-testid="ltt-try">
      <h3 className="aspH">Проба</h3>
      <label className="aspLabel">Фраза (русская или английская)<textarea className="aspInput" rows={2} value={text} onChange={e => setText(e.target.value)} /></label>
      <div className="aspRow">
        <select className="aspInput" value={pick} onChange={e => setCode(e.target.value)} aria-label="Голос">{voices.map(v => <option key={v.code} value={v.code}>{v.title}</option>)}</select>
        <button type="button" className="aspSay" disabled={busy || !pick || !text.trim()} onClick={say} data-testid="ltt-say">{busy ? 'Озвучиваю…' : 'Сказать'}</button>
      </div>
      {out?.url && <><audio controls autoPlay src={out.url} /><p className="aspHint">{out.info}</p></>}
      {out?.error && <p className="aspHint aspBad" role="alert">{out.error}</p>}
    </section>
  )
}
