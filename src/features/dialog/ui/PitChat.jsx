import { memo, useEffect, useRef, useState } from 'react'
import PitAvatar from '../../../shared/ui/PitAvatar.jsx'
import { withVoice } from '../dialogVoice.js'

// «Мини-чат» Пита (владелец: «иконка Пита всегда сверху в правом углу, подсказки — как мини-чат»). Аватар Пита всегда в правом верхнем углу;
// под ним — сообщения Пита за ТЕКУЩИЙ ход (подколка + подсказка), они остаются на экране, пока ученик не ответит (подсказку надо видеть, пока говоришь).
// Тап по аватару сворачивает/разворачивает сообщения. Пока идёт очередь реплик Пита (speaking — coach), панель микрофона закрыта; реплика
// «дозвучала» через время чтения (с озвучкой — на длину файла): onEnded(at) один раз. lines — сообщения за ход ({ text, kind: 'tease' | 'hint' | 'model' | 'choices' }), speaking — реплика
// очереди или null, voice — озвучка Пита из dialog.voice (по тексту; новое сообщение звучит само, если файл есть; запрет автозвука браузером — молча остаёмся текстом).
const HOLD_MS = line => Math.max(1400 + String(line?.text ?? '').length * 55, line?.duration ? line.duration * 1000 + 500 : 0)
const MAX_SHOWN = 3

function PitChat({ lines = [], speaking = null, voice = null, at = 0, onEnded }) {
  const [folded, setFolded] = useState(false)
  const endRef = useRef(onEnded)
  useEffect(() => { endRef.current = onEnded })
  const heardCount = useRef(0)
  const audioRef = useRef(null)
  useEffect(() => {
    if (!speaking) return undefined
    const t = setTimeout(() => endRef.current?.(at), HOLD_MS(withVoice(speaking, voice)))
    return () => clearTimeout(t)
  }, [speaking, at, voice])
  useEffect(() => {
    if (lines.length <= heardCount.current) { heardCount.current = lines.length; return }
    heardCount.current = lines.length
    const url = withVoice(lines.at(-1), voice)?.audio
    if (!url) return
    try {
      audioRef.current?.pause()
      audioRef.current = new Audio(url)
      audioRef.current.play()?.catch(() => {}) // автозвук запрещён — остаёмся текстом
    } catch { /* нет Audio — текст */ }
  }, [lines, voice])
  useEffect(() => () => { try { audioRef.current?.pause() } catch { /* нечего останавливать */ } }, [])
  const shown = folded ? [] : lines.slice(-MAX_SHOWN)
  return (
    <div className="dlgPitChat">
      <button type="button" className="dlgPitBtn" onClick={() => setFolded(f => !f)} aria-label="Пит" aria-expanded={!folded}>
        <PitAvatar size={44} />
        {folded && lines.length > 0 && <span className="dlgPitDot" aria-hidden="true" />}
      </button>
      {shown.length > 0 && (
        <div className="dlgPitMsgs" role="log" aria-live="polite">
          {shown.map((l, i) => <p key={`${i}-${l.text}`} className="dlgPitMsg" data-kind={l.kind}>{l.text}</p>)}
        </div>
      )}
    </div>
  )
}

export default memo(PitChat)
