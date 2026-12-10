import { memo, useEffect, useMemo } from 'react'
import AudioModule from '../../player/modules/audio/AudioModule.jsx'

// Голосовое сообщение Пита в чате (вступление и заключение) — НАСТОЯЩЕЕ голосовое чата уроков (владелец 2026-12-01: «голосовые выглядят не как в чате уроков»): тот же `AudioModule` — пузырь, кнопка,
// волна, таймер, расшифровка, печатающаяся под голос, автозапуск. Данные собираются как у ноды `audio`: text + wordTimings ({ w, t, e } — формат ElevenLabs, из карты озвучки dialog.voice обратно
// из { word, start, end }), duration, файл (ссылка или прогретый blob srcOf). Не озвучено — модуль сам откладывает «конец» по длине текста (useMissingMediaFallback). onDone — голос доиграл.
function DialogChatVoice({ id, text, voiceLine = null, srcOf = null, onDone }) {
  const url = voiceLine?.audio ?? null
  const node = useMemo(() => ({
    id: `dlg-${id}`, type: 'audio', isHistory: false,
    typeData: { audio: {
      text, showText: true, ...(voiceLine?.duration ? { duration: voiceLine.duration } : {}),
      ...(voiceLine?.words?.length ? { wordTimings: voiceLine.words.map(w => ({ w: w.word, t: w.start, e: w.end })) } : {}),
    } },
  }), [id, text, voiceLine])
  const file = useMemo(() => (url ? { id: `dlg-file-${id}`, r2Url: srcOf?.(url) ?? url, duration: voiceLine?.duration ?? null } : null), [url, srcOf, id, voiceLine])
  useEffect(() => { if (!url) { const t = setTimeout(() => onDone?.(), 1500 + text.length * 40); return () => clearTimeout(t) } return undefined }, [url, text, onDone]) // нет озвучки: очередь не встаёт
  // не озвучено (в админке ещё не нажали «Озвучить всё»): пустой пузырь голосового бесполезен — показываем то же сообщение обычным текстом, чтобы смысл не терялся
  if (!url) return <div className="playerMsgRow dlgRow"><div className="playerMsgBubble playerMsgBubble--text"><p className="playerText">{text}</p></div></div>
  return <div className="dlgRow"><AudioModule node={node} file={file} onDone={onDone} /></div>
}

export default memo(DialogChatVoice)
