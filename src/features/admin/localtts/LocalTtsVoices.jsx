import { useEffect, useState } from 'react'
import LocalTtsVoiceText from './LocalTtsVoiceText.jsx'
import { deleteLocalVoice, voiceSampleUrl } from '../../../shared/lib/localTts/localTtsControl.js'
import { localTtsCfg, setLocalTtsCfg } from '../../../shared/lib/localTtsApi.js'
import { setMossRole } from '../../../shared/lib/localTts/mossControl.js'

// Вкладка «Озвучка ПК» → «Голоса»: пресеты с названиями (у Квина лежат на ПК в tools/local-tts/voices, у MOSS — в его папке данных). У каждого — образец, «Пит» / «Мия» (кем этот голос говорит в редакторах), удалить.
// eng — движок ('qwen' | 'moss'): у каждого свои пресеты и свои роли. MOSS текст образца не нужен — его поле не показываем.
// extra(v) — добавка под пресетом от движка (у MOSS — какой моделью говорит голос).
export default function LocalTtsVoices({ voices, refresh, eng = 'qwen', extra = null, roles = null }) {
  // roles — у MOSS выбор «кто какой голос» хранится на ПК (не теряется при смене браузера); он главнее записи в браузере
  const [own0, setCfg] = useState(() => localTtsCfg(eng))
  const cfg = roles ? { ...own0, ...roles } : own0
  const [msg, setMsg] = useState('')
  const role = async (who, code) => {
    setCfg(setLocalTtsCfg({ [who]: code }, eng))
    if (eng === 'moss') try { await setMossRole(who, code); refresh() } catch (e) { setMsg(`Не получилось записать выбор на компьютер: ${e.message}`) }
  }
  // Единственный голос из своей записи, а Питу пресет не назначен — назначаем сами (владелец 2026-12-07: озвучил финал, все реплики упали «нет голоса pit»)
  useEffect(() => {
    const own = voices.filter(v => v.source === 'запись')
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (own.length === 1 && !voices.some(v => v.code === cfg.pit)) setCfg(setLocalTtsCfg({ pit: own[0].code }, eng)) // у MOSS выбор следом сам запишется на ПК (syncMossRoles)
    const made = voices.filter(v => v.source.startsWith('придуман')) // так же единственный придуманный голос становится голосом Мии
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (made.length === 1 && !voices.some(v => v.code === cfg.mia)) setCfg(setLocalTtsCfg({ mia: made[0].code }, eng))
  }, [voices, cfg.pit, cfg.mia, eng])
  const drop = async v => { if (!window.confirm(`Удалить голос «${v.title}»?`)) return; try { await deleteLocalVoice(v.code, eng); refresh() } catch (e) { setMsg(`Не получилось: ${e.message}`) } }
  const missing = ['pit', 'mia'].filter(w => !voices.some(v => v.code === cfg[w]))
  return (
    <section className="aspBlock" data-testid="ltt-voices">
      <h3 className="aspH">Голоса (пресеты)</h3>
      {voices.length === 0 && <p className="aspHint">Пока нет ни одного голоса — создайте ниже.</p>}
      {voices.map(v => (
        <div key={v.code} className="lttVoice">
          <div className="lttVoiceHead"><b>{v.title}</b><span className="aspHint">{v.source}, образец {v.seconds} с{v.text || eng === 'moss' ? '' : ' · без текста образца (только тембр)'}</span></div>
          <audio controls preload="none" src={voiceSampleUrl(v.code, eng)} />
          {eng === 'qwen' && <LocalTtsVoiceText voice={v} refresh={refresh} />}
          {extra?.(v)}
          <div className="aspRow">
            <button type="button" className={cfg.pit === v.code ? 'aspChip aspChipOn' : 'aspChip'} onClick={() => role('pit', v.code)}>Голос Пита</button>
            <button type="button" className={cfg.mia === v.code ? 'aspChip aspChipOn' : 'aspChip'} onClick={() => role('mia', v.code)}>Голос Мии</button>
            <button type="button" className="aspChip" disabled={eng === 'moss' && (cfg.pit === v.code || cfg.mia === v.code)} title={eng === 'moss' && (cfg.pit === v.code || cfg.mia === v.code) ? 'Это голос персонажа — сначала назначьте ему другой' : undefined} onClick={() => drop(v)}>Удалить</button>
          </div>
        </div>
      ))}
      {voices.length > 0 && missing.length > 0 && <p className="aspHint aspBad" role="alert">Не выбран голос: {missing.map(w => (w === 'pit' ? 'Пит' : 'Мия')).join(', ')} — отметьте кнопкой у нужного пресета. Пока не выбран, реплики этого персонажа не озвучатся.</p>}
      {msg && <p className="aspHint aspBad" role="alert">{msg}</p>}
    </section>
  )
}
