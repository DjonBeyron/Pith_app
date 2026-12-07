import { useState } from 'react'
import { deleteLocalVoice, voiceSampleUrl } from '../../../shared/lib/localTts/localTtsControl.js'
import { localTtsCfg, setLocalTtsCfg } from '../../../shared/lib/localTtsApi.js'

// Вкладка «Озвучка ПК» → «Голоса»: пресеты с названиями (лежат на ПК в tools/local-tts/voices). У каждого — образец, «Пит» / «Мия» (кем этот голос говорит в редакторах), удалить.
export default function LocalTtsVoices({ voices, refresh }) {
  const [cfg, setCfg] = useState(localTtsCfg)
  const [msg, setMsg] = useState('')
  const role = (who, code) => setCfg(setLocalTtsCfg({ [who]: code }))
  const drop = async v => { if (!window.confirm(`Удалить голос «${v.title}»?`)) return; try { await deleteLocalVoice(v.code); refresh() } catch (e) { setMsg(`Не получилось: ${e.message}`) } }
  const missing = ['pit', 'mia'].filter(w => !voices.some(v => v.code === cfg[w]))
  return (
    <section className="aspBlock" data-testid="ltt-voices">
      <h3 className="aspH">Голоса (пресеты)</h3>
      {voices.length === 0 && <p className="aspHint">Пока нет ни одного голоса — создайте ниже.</p>}
      {voices.map(v => (
        <div key={v.code} className="lttVoice">
          <div className="lttVoiceHead"><b>{v.title}</b><span className="aspHint">{v.source}, образец {v.seconds} с{v.text ? '' : ' · без текста образца (только тембр)'}</span></div>
          <audio controls preload="none" src={voiceSampleUrl(v.code)} />
          <div className="aspRow">
            <button type="button" className={cfg.pit === v.code ? 'aspChip aspChipOn' : 'aspChip'} onClick={() => role('pit', v.code)}>Голос Пита</button>
            <button type="button" className={cfg.mia === v.code ? 'aspChip aspChipOn' : 'aspChip'} onClick={() => role('mia', v.code)}>Голос Мии</button>
            <button type="button" className="aspChip" onClick={() => drop(v)}>Удалить</button>
          </div>
        </div>
      ))}
      {voices.length > 0 && missing.length > 0 && <p className="aspHint aspBad" role="alert">Не выбран голос: {missing.map(w => (w === 'pit' ? 'Пит' : 'Мия')).join(', ')} — отметьте кнопкой у нужного пресета.</p>}
      {msg && <p className="aspHint aspBad" role="alert">{msg}</p>}
    </section>
  )
}
