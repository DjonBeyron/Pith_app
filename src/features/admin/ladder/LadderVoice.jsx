// Озвучка своего слова лесенки: что озвучено (слово и перевод голосом Пита), послушать, озвучить недостающее.
// row — строка для показа (ladderForm.viewRows: row.voice = { word, ru }); voice — useLadderVoice.
export default function LadderVoice({ row, voice, disabled = false }) {
  const v = row.voice
  if (!v) return null
  const missing = !v.word.url || !v.ru.url, busy = voice.busy === row.word, err = voice.errors[row.word]
  const part = (label, x, name) => (x.url
    ? <button type="button" className="ldPlay" onClick={() => voice.play(x.url)} aria-label={`Послушать ${name} ${row.word}`}>▶ {label}</button>
    : <span className="ldNoVoice">{label}: нет</span>)
  return (
    <div className="ldVoice" data-testid="ladder-voice" data-voiced={missing ? '0' : '1'}>
      {part('слово', v.word, 'слово')}
      {part('перевод', v.ru, 'перевод')}
      {missing && <button type="button" className="ldBtn ldVoiceBtn" disabled={disabled || voice.busy != null} onClick={() => voice.voice([row])} aria-label={`Озвучить ${row.word}`}>{busy ? 'Озвучиваю…' : 'Озвучить'}</button>}
      {!missing && <span className="ldVoiceOk">озвучено</span>}
      {err && <span className="ldWhy">Не получилось озвучить: {err}</span>}
    </div>
  )
}
