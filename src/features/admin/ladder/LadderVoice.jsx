// Озвучка своего слова лесенки в раскрытой строке («Изменить»): послушать слово и перевод по отдельности, озвучить только это слово.
// Ошибку озвучки показывает сама строка (LadderRows.jsx).
// row — строка для показа (ladderForm.viewRows: row.voice = { word, ru }); voice — useLadderVoice.
export default function LadderVoice({ row, voice, disabled = false }) {
  const v = row.voice
  if (!v) return null
  const missing = !v.word.url || !v.ru.url, busy = voice.busy === row.word
  const part = (label, x, name) => (x.url
    ? <button type="button" className="ldPlay" onClick={() => voice.play(x.url)} aria-label={`Послушать ${name} ${row.word}`}>▶ {label}</button>
    : <span className="ldNoVoice">{label}: нет</span>)
  return (
    <div className="ldVoice" data-testid="ladder-voice" data-voiced={missing ? '0' : '1'}>
      {part('слово', v.word, 'слово')}
      {part('перевод', v.ru, 'перевод')}
      {missing && <button type="button" className="ldBtn ldVoiceBtn" disabled={disabled || voice.busy != null} onClick={() => voice.voice([row])} aria-label={`Озвучить ${row.word}`}>{busy ? 'Озвучиваю…' : '🔊 Озвучить это слово'}</button>}
      {!missing && <span className="ldVoiceOk">озвучено</span>}
    </div>
  )
}
