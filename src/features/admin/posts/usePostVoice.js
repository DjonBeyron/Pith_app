import { useCallback, useEffect, useRef, useState } from 'react'
import { cachedWordAudio, subscribeWordAudio, listWordAudio } from '../../../shared/lib/wordAudio/wordAudioApi.js'
import { generateWordAudio } from '../../../shared/lib/wordAudio/wordAudioGenerate.js'

// Озвучка фраз поста прямо из конструктора — тем же путём, что слова «Встряхни память» и свои слова лесенки
// (admin/ladder/useLadderVoice.js): ElevenLabs, голос Пита → R2 → общая библиотека word_audio. Озвученное один раз годится и посту,
// и уроку, и игре, и повторно не озвучивается. Одна подписка на библиотеку на весь конструктор.
// → { lib, busy (ключ, который озвучивается | null), errors: { ключ: текст }, voice(jobs), play(url) }; jobs — postCheck.voiceJobs
export function usePostVoice({ generate = generateWordAudio, load = listWordAudio } = {}) {
  const [lib, setLib] = useState(() => cachedWordAudio())
  const [busy, setBusy] = useState(null)
  const [errors, setErrors] = useState({})
  const audio = useRef(null)
  useEffect(() => { const off = subscribeWordAudio(setLib); load().then(l => setLib(prev => prev ?? l)).catch(() => {}); return off }, [load])
  useEffect(() => () => { audio.current?.pause() }, [])

  const voice = useCallback(async jobs => {
    const failed = {}
    for (const job of jobs) {
      setBusy(job.key)
      try { await generate(job.key, job.text) } catch (e) { failed[job.key] = e?.message || 'ошибка' }
    }
    setErrors(prev => { const next = { ...prev }; for (const j of jobs) delete next[j.key]; return { ...next, ...failed } })
    setBusy(null)
  }, [generate])

  const play = useCallback(url => {
    if (!url) return
    audio.current?.pause()
    audio.current = new Audio(url)
    audio.current.play().catch(() => {})
  }, [])

  return { lib, busy, errors, voice, play }
}
