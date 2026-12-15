import { useState } from 'react'
import { editLocalVoice } from '../../../../shared/lib/localTts/localTtsControl.js'

const name = x => `дообученная: ${x.run} · ${x.ckpt.replace('checkpoint-epoch-', 'эпоха ')}`

// MOSS → «Голоса»: какой моделью говорит этот голос (владелец 2026-12-15: «Мия строго на стандартной, Пит — через эпоху 3»).
// Сервер держит в памяти сразу все выбранные модели (tools/local-tts/moss_pool.py) и сам отдаёт реплику нужной — в уроке ничего переключать не надо.
// main — модель, с которой запущен сервер ('' — стандартная); load — ход догрузки второй модели.
export default function MossVoiceModel({ voice, models, main, load, refresh }) {
  const [msg, setMsg] = useState('')
  const pick = async model => { setMsg(''); try { await editLocalVoice(voice.code, { model }, 'moss'); refresh() } catch (e) { setMsg(`Не получилось: ${e.message}`) } }
  const gone = voice.model && voice.model !== 'base' && !models.some(x => x.path === voice.model)
  const running = main ? (models.find(x => x.path === main) ? name(models.find(x => x.path === main)) : main) : 'стандартная'
  return (
    <label className="aspHint" data-testid={`moss-voice-model-${voice.code}`}>Какой моделью говорит:{' '}
      <select className="aspInput" value={voice.model ?? ''} onChange={e => pick(e.target.value)} aria-label={`Модель для голоса «${voice.title}»`}>
        <option value="">той, что запущена (сейчас {running})</option>
        <option value="base">всегда стандартной (без дообучения)</option>
        {models.map(x => <option key={x.path} value={x.path}>всегда — {name(x)}</option>)}
        {gone && <option value={voice.model}>{voice.model} — удалена</option>}
      </select>
      {gone && <span className="aspBad" role="alert"> Этой модели больше нет — выберите другую, иначе голос не озвучит ничего.</span>}
      {load?.state === 'run' && <span role="status"> Идёт: {load.text} — около минуты.</span>}
      {load?.state === 'fail' && <span className="aspBad" role="alert"> {load.error}</span>}
      {msg && <span className="aspBad" role="alert"> {msg}</span>}
    </label>
  )
}
