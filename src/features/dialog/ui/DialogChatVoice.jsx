import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import AudioModule from '../../player/modules/audio/AudioModule.jsx'

// Голосовое сообщение Пита в чате (вступление и заключение) — НАСТОЯЩЕЕ голосовое чата уроков (владелец 2026-12-01: «голосовые выглядят не как в чате уроков»): тот же `AudioModule` — пузырь, кнопка,
// волна, таймер, расшифровка, печатающаяся под голос. Данные собираются как у ноды `audio`: text + wordTimings ({ w, t, e } — формат ElevenLabs, из карты озвучки dialog.voice обратно
// из { word, start, end }), duration, файл (ссылка или прогретый blob srcOf). onDone — голос доиграл (один раз: повторное прослушивание очередь чата не трогает).
// Запуск — свой: `AudioModule` сам не стартует (в уроке голосовое запускают касанием), а очередь чата ждёт его конца — после кафе голосовое стояло с кольцом загрузки, и разбор не шёл дальше.
// Поэтому: пузырь приехал — нажимаем его ▶ сами; не заиграло (запрет автозапуска, файл не грузится) — расшифровка показывается целиком (кнопка ▶ остаётся), очередь идёт дальше.
export const VOICE_START_MS = 300   // пузырь доехал — запуск
export const VOICE_DENIED_MS = 2500 // к этому времени элемент снова на паузе и звука не было: запуск отклонён
export const VOICE_STUCK_MS = 7000  // звук так и не пошёл (сеть, зависший элемент)
export const VOICE_TAIL_MS = 10000  // сверх длины записи: поставили на паузу — очередь всё равно не стоит

function DialogChatVoice({ id, text, voiceLine = null, srcOf = null, onDone }) {
  const url = voiceLine?.audio ?? null, dur = voiceLine?.duration > 0 ? voiceLine.duration : 0
  const row = useRef(null)
  const fired = useRef(false)
  const [flat, setFlat] = useState(false) // голос сам не запустился: расшифровка целиком, как у прослушанного
  const done = useCallback(() => { if (fired.current) return; fired.current = true; onDone?.() }, [onDone])
  const node = useMemo(() => ({
    id: `dlg-${id}`, type: 'audio', isHistory: flat,
    typeData: { audio: {
      text, showText: true, ...(voiceLine?.duration ? { duration: voiceLine.duration } : {}),
      ...(voiceLine?.words?.length ? { wordTimings: voiceLine.words.map(w => ({ w: w.word, t: w.start, e: w.end })) } : {}),
    } },
  }), [id, text, voiceLine, flat])
  // blobUrl + metaDone: файл уже «скачан прогревом» (или играет потоком) — иначе модуль крутит кольцо загрузки до события loadeddata, которого на iOS без запуска не бывает, и ждёт волну от прогрева уроков
  const file = useMemo(() => (url ? { id: `dlg-file-${id}`, blobUrl: srcOf?.(url) ?? url, duration: voiceLine?.duration ?? null, metaDone: true } : null), [url, srcOf, id, voiceLine])
  useEffect(() => { if (!url) { const t = setTimeout(done, 1500 + text.length * 40); return () => clearTimeout(t) } return undefined }, [url, text, done]) // нет озвучки: очередь не встаёт
  useEffect(() => {
    const el = row.current
    if (!url || flat || !el) return undefined
    let started = false, tail = 0
    const audio = () => el.querySelector('audio')
    const giveUp = () => { if (started) return; setFlat(true); done() }
    const onPlaying = () => { if (started) return; started = true; tail = setTimeout(done, (dur ? dur * 1000 : text.length * 80) + VOICE_TAIL_MS) }
    el.addEventListener('playing', onPlaying, true) // событие медиа не всплывает — ловим на спуске
    const go = setTimeout(() => { if (audio()?.paused) el.querySelector('.playerAudioBtn')?.click() }, VOICE_START_MS)
    const denied = setTimeout(() => { if (audio()?.paused !== false) giveUp() }, VOICE_DENIED_MS)
    const stuck = setTimeout(giveUp, VOICE_STUCK_MS)
    return () => { el.removeEventListener('playing', onPlaying, true); clearTimeout(go); clearTimeout(denied); clearTimeout(stuck); clearTimeout(tail) }
  }, [url, flat, done, dur, text]) // voiceLine — новый объект на каждый рендер чата, в зависимости идёт только длина
  // не озвучено (в админке ещё не нажали «Озвучить всё»): пустой пузырь голосового бесполезен — показываем то же сообщение обычным текстом, чтобы смысл не терялся
  if (!url) return <div><div className="playerMsgRow dlgRow"><div className="playerMsgBubble playerMsgBubble--text"><p className="playerText">{text}</p></div></div></div> // строка — в обёртке, как у ленты урока (PlayerFeed меряет толчок истории по соседям обёртки)
  return <div className="dlgRow" ref={row}><AudioModule key={flat ? 'flat' : 'live'} node={node} file={file} onDone={done} /></div>
}

export default memo(DialogChatVoice)
