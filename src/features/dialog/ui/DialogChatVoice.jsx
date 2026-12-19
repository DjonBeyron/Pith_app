import { memo, useCallback, useEffect, useMemo, useRef } from 'react'
import AudioModule from '../../player/modules/audio/AudioModule.jsx'

// Голосовое сообщение Пита в чате (вступление и заключение) — НАСТОЯЩЕЕ голосовое чата уроков (владелец 2026-12-01: «голосовые выглядят не как в чате уроков»): тот же `AudioModule` — пузырь, кнопка,
// волна, таймер, расшифровка, печатающаяся под голос. Данные собираются как у ноды `audio`: text + wordTimings ({ w, t, e } — формат ElevenLabs, из карты озвучки dialog.voice обратно
// из { word, start, end }), duration, файл (ссылка или прогретый blob srcOf). bare — голосовое БЕЗ расшифровки (showText: false, как у ноды урока со снятой галочкой текста): только плеер.
// onDone — голос ДОСЛУШАН до конца (один раз: повторное прослушивание очередь чата не трогает). Очередь чата ждёт именно этого (владелец 2026-12-19: «пока не прослушаем его — не появляется сводка»):
// пузырь приехал — нажимаем его ▶ сами (`AudioModule` сам не стартует); запуск отклонён (запрет автозапуска на iPhone) — пузырь стоит с ▶ и ждёт, пока ученик запустит и дослушает.
// Раньше при отказе запуска модуль пересоздавался «прослушанным» (key) и очередь шла дальше: новая строка ленты въезжала и звучала ВТОРОЙ раз — «двойная сработка» после кафе.
// Запасные выходы — только когда слушать нечего: файла озвучки нет вовсе (ниже) или он не загрузился (это решает сам модуль: повтор → таймер → onDone, useAudioLoadFail.js).
export const VOICE_START_MS = 300 // пузырь доехал — запуск

function DialogChatVoice({ id, text, bare = false, voiceLine = null, srcOf = null, onDone }) {
  const url = voiceLine?.audio ?? null
  const row = useRef(null)
  const fired = useRef(false)
  const done = useCallback(() => { if (fired.current) return; fired.current = true; onDone?.() }, [onDone])
  const node = useMemo(() => ({
    id: `dlg-${id}`, type: 'audio',
    typeData: { audio: {
      text, showText: !bare, ...(voiceLine?.duration ? { duration: voiceLine.duration } : {}),
      ...(voiceLine?.words?.length ? { wordTimings: voiceLine.words.map(w => ({ w: w.word, t: w.start, e: w.end })) } : {}),
    } },
  }), [id, text, bare, voiceLine])
  // blobUrl + metaDone: файл уже «скачан прогревом» (или играет потоком) — иначе модуль крутит кольцо загрузки до события loadeddata, которого на iOS без запуска не бывает, и ждёт волну от прогрева уроков
  const file = useMemo(() => (url ? { id: `dlg-file-${id}`, blobUrl: srcOf?.(url) ?? url, duration: voiceLine?.duration ?? null, metaDone: true } : null), [url, srcOf, id, voiceLine])
  useEffect(() => { if (!url) { const t = setTimeout(done, 1500 + text.length * 40); return () => clearTimeout(t) } return undefined }, [url, text, done]) // нет озвучки: очередь не встаёт
  useEffect(() => {
    const el = row.current
    if (!url || !el) return undefined
    const go = setTimeout(() => { if (el.querySelector('audio')?.paused) el.querySelector('.playerAudioBtn')?.click() }, VOICE_START_MS)
    return () => clearTimeout(go)
  }, [url])
  // не озвучено (в админке ещё не нажали «Озвучить всё»): пустой пузырь голосового бесполезен — показываем то же сообщение обычным текстом, чтобы смысл не терялся
  if (!url) return <div><div className="playerMsgRow dlgRow"><div className="playerMsgBubble playerMsgBubble--text"><p className="playerText">{text}</p></div></div></div> // строка — в обёртке, как у ленты урока (PlayerFeed меряет толчок истории по соседям обёртки)
  return <div className="dlgRow" ref={row}><AudioModule node={node} file={file} onDone={done} /></div>
}

export default memo(DialogChatVoice)
