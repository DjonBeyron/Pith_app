import { postKey, LIMITS } from '../../posts/postModel.js'
import { POST_TEXTS as T, fill } from '../../posts/postTexts.js'

// Поля одной живой фразы в конструкторе: английский текст, перевод, отметка «играет» и озвучка (что озвучено, послушать, озвучить).
// voice — usePostVoice; ruKey — ключ озвучки перевода голосом Пита, когда он нужен настоящей игре (иначе null).
export default function PostPhraseField({ en, ru, play, onEn, onRu, onPlay, labels, voice, ruKey = null, disabled = false }) {
  const key = postKey(en)
  const url = key && voice.lib instanceof Map ? voice.lib.get(key)?.url ?? null : null
  const ruUrl = ruKey && voice.lib instanceof Map ? voice.lib.get(ruKey)?.url ?? null : null
  const busy = voice.busy != null
  const err = voice.errors[key] ?? (ruKey ? voice.errors[ruKey] : null)
  const jobs = [...(key && !url ? [{ key, text: en }] : []), ...(ruKey && !ruUrl ? [{ key: ruKey, text: ru }] : [])]
  return (
    <div className="pstPhrase" data-testid="post-phrase-field" data-voiced={en && !jobs.length ? '1' : '0'}>
      <label className="pstField"><span className="pstLabel">{labels.en}</span>
        <input className="pstInput" value={en} maxLength={LIMITS.en} disabled={disabled} onChange={e => onEn(e.target.value)} lang="en" autoCapitalize="sentences" /></label>
      <label className="pstField"><span className="pstLabel">{labels.ru}</span>
        <input className="pstInput" value={ru} maxLength={LIMITS.ru} disabled={disabled} onChange={e => onRu(e.target.value)} lang="ru" /></label>
      <div className="pstVoice">
        {onPlay && <label className="pstCheck" title={T.playFlagHint}><input type="checkbox" checked={!!play} disabled={disabled} onChange={e => onPlay(e.target.checked)} />{T.playFlag}</label>}
        {en && (url
          ? <button type="button" className="pstBtn pstBtn--play" onClick={() => voice.play(url)} aria-label={`${T.voiceListen}: ${en}`}>▶ {T.voiceOk}</button>
          : <span className="pstNoVoice">{T.voiceNone}</span>)}
        {ruKey && (ruUrl
          ? <button type="button" className="pstBtn pstBtn--play" onClick={() => voice.play(ruUrl)} aria-label={`${T.voiceListen}: ${ru}`}>▶ {T.voiceRuNote}</button>
          : <span className="pstNoVoice">{T.voiceRuNote}: {T.voiceNone}</span>)}
        {jobs.length > 0 && <button type="button" className="pstBtn pstBtn--voice" disabled={disabled || busy} onClick={() => voice.voice(jobs)} aria-label={`${T.voiceBtn}: ${en}`}>{jobs.some(j => j.key === voice.busy) ? T.voiceBusy : T.voiceBtn}</button>}
      </div>
      {err && <span className="pstErr" role="alert">{fill(T.voiceErr, { err })}</span>}
    </div>
  )
}
