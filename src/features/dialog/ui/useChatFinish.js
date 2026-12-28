import { useEffect, useRef, useState } from 'react'

// Конец чата финала (владелец 2026-12-28: «финал должен кончаться, как обычный урок, подсчётом результатов после просмотра последнего кружка»):
// разбор показан и кружок досмотрен — итог урока открывается сам через FINISH_DELAY_MS; кружок не запускали или свернули, не досмотрев, — он не запирает выход: появляется кнопка «Итог».
// Голосовое «вернулись» слушают обязательно (разбор идёт после того, как оно доиграло), но ученика не запирает: не запускают — через VOICE_SKIP_OFFSET_MS очередь идёт дальше (пузырь с ▶ остаётся).

export const FINISH_DELAY_MS = 2000 // как у обычного урока (player/useLessonFinish.js)
export const BUTTON_WAIT_MS = 9000 // последний кружок не запустили
export const STOPPED_WAIT_MS = 1200 // запустили и остановили / свернули
export const VOICE_SKIP_OFFSET_MS = 20000
const TICK_MS = 300

/** Зовёт onLate, когда isPlaying() молчит дольше wait: до первого запуска — wait.first, после остановки — wait.stopped. Пока играет — отсчёт стоит */
export function watchIdle(isPlaying, onLate, { first, stopped = first }) {
  let idle = 0, played = false
  const t = setInterval(() => {
    if (isPlaying()) { played = true; idle = 0; return }
    idle += TICK_MS
    if (idle >= (played ? stopped : first)) { clearInterval(t); onLate() }
  }, TICK_MS)
  return () => clearInterval(t)
}

const voicePlaying = root => [...(root?.querySelectorAll('audio[data-voice]') ?? [])].some(a => !a.paused && !a.ended)
const circlePlaying = root => [...(root?.querySelectorAll('.playerSceneCircle') ?? [])].some(c => c.dataset.status === 'playing')

/** Очередь не ждёт голосовое id бесконечно: release(id) */
export function useVoiceRelease(rootRef, id, release) {
  useEffect(() => (id ? watchIdle(() => voicePlaying(rootRef.current), () => release(id), { first: VOICE_SKIP_OFFSET_MS }) : undefined), [rootRef, id, release])
}

/** onFinish — открыть итог (null — итога ещё нет или он уже открыт); done — всё показано и досмотрено; lastCircle — id последнего кружка, пока он держит очередь.
 * @returns {boolean} показать кнопку «Итог» */
export function useChatFinish(rootRef, { onFinish, done, lastCircle }) {
  const can = !!onFinish
  const open = useRef(onFinish)
  useEffect(() => { open.current = onFinish })
  useEffect(() => { if (!can || !done) return undefined; const t = setTimeout(() => open.current?.(), FINISH_DELAY_MS); return () => clearTimeout(t) }, [can, done])
  const [late, setLate] = useState(null) // кружок, которого не дождались
  useEffect(() => (can && lastCircle ? watchIdle(() => circlePlaying(rootRef.current), () => setLate(lastCircle), { first: BUTTON_WAIT_MS, stopped: STOPPED_WAIT_MS }) : undefined), [rootRef, can, lastCircle])
  return can && !!lastCircle && late === lastCircle
}
