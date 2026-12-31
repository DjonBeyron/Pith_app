import { useEffect, useRef, useState } from 'react'
import { isWeakDevice } from '../../../shared/lib/deviceTier.js'
import { createPitMouth } from './introPitMouth.js'

const calm = () => { try { return isWeakDevice() || !!globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches } catch { return true } }

// Голос приглашения на слайде Пита — по правилам ленты: звучит, когда слайд на экране (on) и звук ленты включён (soundOn);
// ушли со слайда, скрыли вкладку или выключили звук — стоп. Один раз за показ слайда (не по кругу). Озвучки нет — слайд молчит.
//   variant — 'invite' | 'again' | 'later' (у «вернуться можно» голоса нет); warm — слайд рядом или на экране: пора узнать адрес файла;
//   pitRef — ссылка на Пита (IntroPit, его mouth(shape)): двигается, только пока идёт звук; слабое устройство и «меньше движения» — рот не двигается.
// Неактивный слайд: ни звука, ни таймеров, ни слушателей. → { voiced, blocked, playNow }: voiced — файл озвучки есть (чип «Включить звук»
// имеет смысл); blocked — браузер не дал начать сам; playNow — запуск из жеста
export function useInviteVoice({ variant, warm, on, soundOn, pitRef, load = null, createAudio = url => new Audio(url) }) {
  const [clip, setClip] = useState(null) // { variant, url } — адрес файла для своего варианта
  useEffect(() => {
    if (!warm || variant === 'later') return undefined
    let live = true
    const job = load ? load(variant) : import('./introInviteLine.js').then(m => m.inviteAudio(variant))
    job.then(a => { if (live) setClip(a?.url ? { variant, url: a.url } : null) }).catch(() => {})
    return () => { live = false }
  }, [warm, variant, load])
  const url = clip?.variant === variant ? clip.url : null

  // Один <audio> на показ слайда: заводится, когда слайд на экране и адрес известен; файл качается только при запуске (preload none)
  const made = useRef(createAudio)
  const audioRef = useRef(null)
  const [blocked, setBlocked] = useState(false) // браузер не дал начать без жеста (iOS) — слайд покажет чип «Включить звук»
  useEffect(() => { made.current = createAudio }, [createAudio])
  useEffect(() => {
    if (!on || !url) return undefined
    const mouth = calm() ? null : createPitMouth({ draw: shape => pitRef?.current?.mouth(shape) })
    const quiet = () => mouth?.stop()
    let audio = null
    try {
      audio = made.current(url)
      audio.preload = 'none'
      audio.onplaying = () => { setBlocked(false); mouth?.start() }
      audio.onpause = audio.onended = audio.onerror = quiet
    } catch { audio = null }
    audioRef.current = audio
    return () => {
      quiet()
      audioRef.current = null
      setBlocked(false)
      if (!audio) return
      audio.onplaying = audio.onpause = audio.onended = audio.onerror = null
      try { audio.pause() } catch { /* уже остановлен */ }
    }
  }, [on, url, pitRef])
  useEffect(() => {
    const audio = on && url ? audioRef.current : null
    if (!audio) return
    try {
      if (soundOn) audio.play()?.catch?.(() => setBlocked(true))
      else audio.pause()
    } catch { /* звука нет — слайд остаётся текстом */ }
  }, [on, url, soundOn])
  /** Запуск из жеста (тап по чипу «Включить звук»): на iOS звук без жеста не начинается */
  const playNow = () => { try { audioRef.current?.play()?.catch?.(() => {}) } catch { /* нет звука */ } }
  return { voiced: !!url, blocked, playNow }
}
