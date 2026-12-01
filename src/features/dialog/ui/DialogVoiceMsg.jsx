import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Play, Volume2 } from 'lucide-react'
import { playPitUrl, stopPitAudio } from './pitAudio.js'

// Голосовое сообщение Пита в чате (вступление и заключение): играет само, когда появилось (как голосовые учителя в уроке), показывает полоски голоса, длительность и расшифровку текстом.
// Нет озвучки (ещё не озвучено в админке) — остаётся расшифровка; onDone() зовётся, когда голос доиграл (или по запасному таймеру) — чат показывает следующее сообщение, не шквалом.
// audio — ссылка (dialog.voice), srcOf — прогретый blob, duration — секунды.
const bars = text => Array.from({ length: 26 }, (_, i) => 6 + ((text.charCodeAt(i % text.length) * (i + 3)) % 17))
const fmt = s => `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, '0')}`

function DialogVoiceMsg({ text, audio = null, srcOf = null, duration = null, onDone }) {
  const [playing, setPlaying] = useState(false)
  const doneRef = useRef(false)
  const cb = useRef(onDone)
  useEffect(() => { cb.current = onDone })
  const finish = useCallback(() => { if (!doneRef.current) { doneRef.current = true; setPlaying(false); cb.current?.() } }, [])
  useEffect(() => {
    const wait = (duration ? duration * 1000 : 1500 + text.length * 60) + 3500 // запасной таймер: звук мог не пойти
    const guard = setTimeout(finish, wait)
    if (audio) { setPlaying(true); playPitUrl(audio, srcOf, finish) } // eslint-disable-line react-hooks/set-state-in-effect
    else setTimeout(finish, 1200 + text.length * 25)
    return () => { clearTimeout(guard); if (audio) stopPitAudio() }
  }, [audio, srcOf, duration, text, finish])
  const heights = useMemo(() => bars(text), [text])
  const dur = duration ?? Math.max(2, text.length * 0.07)
  const n = heights.length
  return (
    <div className="dlgVoice" data-playing={playing ? '1' : '0'}>
      <div className="dlgVoiceRow">
        <span className="dlgVoicePlay" aria-hidden="true">{playing ? <Volume2 size={16} /> : <Play size={16} />}</span>
        <span className="dlgVoiceBars" aria-hidden="true">
          {heights.map((h, i) => <i key={i} style={{ height: h, animationDelay: `${((i / n) * dur).toFixed(2)}s` }} />)}
        </span>
        <span className="dlgVoiceDur">{fmt(dur)}</span>
      </div>
      <p className="playerText dlgVoiceText">{text}</p>
    </div>
  )
}

export default memo(DialogVoiceMsg)
