import { useCallback, useEffect, useRef, useState } from 'react'
import { cachedWordAudio, subscribeWordAudio, listWordAudio } from '../../../shared/lib/wordAudio/wordAudioApi.js'
import { generateWordAudio } from '../../../shared/lib/wordAudio/wordAudioGenerate.js'
import { retryOnBorrow } from '../../../shared/lib/ttsBorrowAsk.js'

// Озвучка фраз поста прямо из конструктора — тем же путём, что слова «Встряхни память» и свои слова лесенки
// (admin/ladder/useLadderVoice.js): ElevenLabs, голос Пита → R2 → общая библиотека word_audio. Озвученное один раз годится и посту,
// и уроку, и игре, и повторно не озвучивается. Одна подписка на библиотеку на весь конструктор.
// → { lib, busy (ключ, который озвучивается | null), errors: { ключ: текст }, voice(jobs), play(url) }; jobs — postCheck.voiceJobs
export function usePostVoice({ generate = generateWordAudio, load = listWordAudio, borrow = retryOnBorrow } = {}) {
  const [lib, setLib] = useState(() => cachedWordAudio())
  const [busy, setBusy] = useState(null)
  const [errors, setErrors] = useState({})
  const audio = useRef(null)
  useEffect(() => { const off = subscribeWordAudio(setLib); load().then(l => setLib(prev => prev ?? l)).catch(() => {}); return off }, [load])
  useEffect(() => () => { audio.current?.pause() }, [])

  const voice = useCallback(async jobs => {
    const pass = async list => { // один прогон: что упало — { ключ: текст ошибки }
      const failed = {}
      for (const job of list) {
        setBusy(job.key)
        try { await generate(job.key, job.text) } catch (e) { failed[job.key] = e?.message || 'ошибка' }
      }
      return failed
    }
    // Кончились кредиты у аккаунта Пита — вопрос «занять у Мии?» и повтор только упавшего (shared/lib/ttsBorrowAsk.js)
    const failed = await borrow(await pass(jobs), keys => pass(jobs.filter(j => keys.includes(j.key))))
    setErrors(prev => { const next = { ...prev }; for (const j of jobs) delete next[j.key]; return { ...next, ...failed } })
    setBusy(null)
  }, [generate, borrow])

  const play = useCallback(url => {
    if (!url) return
    audio.current?.pause()
    audio.current = new Audio(url)
    audio.current.play().catch(() => {})
  }, [])

  return { lib, busy, errors, voice, play }
}
