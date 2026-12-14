import { useEffect, useState } from 'react'
import { generateSpeechLocal, localTtsCfg, setLocalTtsCfg } from '../../../shared/lib/localTtsApi.js'
import { cleanStyle, sameStyle, styleText } from '../../../shared/lib/localTts/voiceStyle.js'
import LocalTtsStyle from './LocalTtsStyle.jsx'

const WHO = { pit: 'Пита', mia: 'Мии' }

// Вкладка «Озвучка ПК» → «Проба»: сказать свою фразу выбранным голосом и послушать — до того, как озвучивать уроки. Тут же «как звучит» (LocalTtsStyle.jsx: живость, яркость, громкость):
// подобрали на слух — «Сохранить для Пита / Мии»: голос и настройки становятся его голосом во всех редакторах (владелец 2026-12-11). Показывает, сколько секунд ушло и сколько слов получили тайминг.
export default function LocalTtsTry({ voices, eng = 'qwen' }) {
  const [text, setText] = useState('Привет! Сегодня закажем пиццу. I would like a large pizza, please.')
  const [code, setCode] = useState('')
  const [cfg, setCfg] = useState(() => localTtsCfg(eng))
  const [style, setStyle] = useState(() => cleanStyle(localTtsCfg(eng).style.pit, eng))
  const [busy, setBusy] = useState(false)
  const [sec, setSec] = useState(0)
  useEffect(() => { if (!busy) return undefined; const t0 = Date.now(); const t = setInterval(() => setSec(Math.round((Date.now() - t0) / 1000)), 1000); return () => { clearInterval(t); setSec(0) } }, [busy])
  const [out, setOut] = useState(null) // { url, info } | { error }
  const [msg, setMsg] = useState('')
  useEffect(() => () => { if (out?.url) URL.revokeObjectURL(out.url) }, [out])
  const pick = code || voices[0]?.code || ''
  const title = voices.find(v => v.code === pick)?.title ?? pick
  const say = async () => {
    setBusy(true); const t0 = Date.now()
    try { const { file, wordTimings } = await generateSpeechLocal(text.trim(), { localVoice: pick, style, engine: eng }); setOut({ url: URL.createObjectURL(file), info: `Готово за ${((Date.now() - t0) / 1000).toFixed(1)} с · слов с таймингом: ${wordTimings.length} · ${styleText(style, eng)}` }) } catch (e) { setOut({ error: e.message }) }
    setBusy(false)
  }
  const save = who => { setCfg(setLocalTtsCfg({ [who]: pick, style: { ...cfg.style, [who]: style } }, eng)); setMsg(`Сохранено: голос ${WHO[who]} — «${title}», ${styleText(style, eng)}. Так он теперь звучит во всех редакторах; уже озвученные реплики не меняются — переозвучьте нужные.`) }
  const load = who => { setStyle(cleanStyle(cfg.style[who], eng)); if (voices.some(v => v.code === cfg[who])) setCode(cfg[who]); setMsg('') }
  return (
    <section className="aspBlock" data-testid="ltt-try">
      <h3 className="aspH">Проба</h3>
      <label className="aspLabel">Фраза (русская или английская)<textarea className="aspInput" rows={2} value={text} onChange={e => setText(e.target.value)} /></label>
      <div className="aspRow">
        <select className="aspInput" value={pick} onChange={e => setCode(e.target.value)} aria-label="Голос">{voices.map(v => <option key={v.code} value={v.code}>{v.title}</option>)}</select>
        <button type="button" className="aspSay" disabled={busy || !pick || !text.trim()} onClick={say} data-testid="ltt-say">{busy ? `Озвучиваю… ${sec} с` : 'Сказать'}</button>
      </div>
      {out?.url && <><audio controls autoPlay src={out.url} /><p className="aspHint">{out.info}</p></>}
      {out?.error && <p className="aspHint aspBad" role="alert">{out.error}</p>}
      <h3 className="aspH">Как звучит</h3>
      <p className="aspHint">Настроение словами («скажи весело») эта модель не понимает — манеру она берёт из образца голоса: нужен бодрый Пит — сделайте пресет из бодрого куска записи. Здесь — то, что можно подкрутить поверх пресета. Меняйте и жмите «Сказать».</p>
      <LocalTtsStyle value={style} eng={eng} onChange={s => { setStyle(cleanStyle(s, eng)); setMsg('') }} />
      <div className="aspRow">
        {['pit', 'mia'].map(who => <button key={who} type="button" className="aspSay" disabled={!pick} onClick={() => save(who)} data-testid={`ltt-save-${who}`}>Сохранить для {WHO[who]}</button>)}
      </div>
      {['pit', 'mia'].map(who => (
        <p key={who} className="aspHint">Сейчас у {WHO[who]}: «{voices.find(v => v.code === cfg[who])?.title ?? 'голос не выбран'}», {styleText(cfg.style[who], eng)}{sameStyle(cfg.style[who], style, eng) && cfg[who] === pick ? ' — это и выбрано' : <> · <button type="button" className="lttLink" onClick={() => load(who)}>взять в пробу</button></>}</p>
      ))}
      {msg && <p className="aspHint" role="status">{msg}</p>}
    </section>
  )
}
