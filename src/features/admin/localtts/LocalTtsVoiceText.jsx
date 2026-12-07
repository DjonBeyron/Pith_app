import { useState } from 'react'
import { editLocalVoice } from '../../../shared/lib/localTts/localTtsControl.js'

// Текст образца у пресета голоса: что именно сказано в записи. Модель опирается на него, когда перенимает голос, — ошибка распознавания (пропущенное или не то слово) заметно портит похожесть.
// Послушайте образец и поправьте текст слово в слово.
export default function LocalTtsVoiceText({ voice, refresh }) {
  const [text, setText] = useState(voice.text)
  const [msg, setMsg] = useState('')
  const save = async () => { try { await editLocalVoice(voice.code, { text }); setMsg('Сохранено'); refresh() } catch (e) { setMsg(`Не получилось: ${e.message}`) } }
  return (
    <label className="aspLabel">Что сказано в образце (слово в слово — от этого зависит похожесть)
      <textarea className="aspInput" rows={2} value={text} onChange={e => { setText(e.target.value); setMsg('') }} />
      <span className="aspRow"><button type="button" className="aspChip" disabled={text.trim() === voice.text} onClick={save}>Сохранить текст</button>{msg && <span className="aspHint" role="status">{msg}</span>}</span>
    </label>
  )
}
