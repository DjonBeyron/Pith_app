import { useCallback, useEffect, useRef, useState } from 'react'
import { cachedWordAudio, subscribeWordAudio } from '../../../shared/lib/wordAudio/wordAudioApi.js'
import { generateWordAudio } from '../../../shared/lib/wordAudio/wordAudioGenerate.js'
import { voiceJobs } from './ladderOwn.js'
import { retryOnBorrow } from '../../../shared/lib/ttsBorrowAsk.js'

// Озвучка своих слов лесенки прямо из формы — тем же путём, каким админка озвучивает слова и переводы «Встряхни память»
// (shared/lib/wordAudio/wordAudioGenerate.js: ElevenLabs, голос Пита → R2 → библиотека word_audio). Слово — ключ слова,
// перевод — ключ `ru:перевод`. Библиотека общая: озвученное один раз годится и уроку, и игре, и повторно не озвучивается.
// → { lib (свежая библиотека), busy (какое слово озвучивается | null), errors: { слово: текст }, voice(rows), play(url) }
export function useLadderVoice({ generate = generateWordAudio, borrow = retryOnBorrow } = {}) {
  const [lib, setLib] = useState(() => cachedWordAudio())
  const [busy, setBusy] = useState(null)
  const [errors, setErrors] = useState({})
  const audio = useRef(null)
  useEffect(() => subscribeWordAudio(setLib), [])
  useEffect(() => () => { audio.current?.pause() }, [])

  const voice = useCallback(async rows => {
    const pass = async list => { // один прогон: что упало — { слово: текст ошибки }
      const failed = {}
      for (const job of voiceJobs(list, cachedWordAudio() ?? lib)) {
        setBusy(job.word)
        try { await generate(job.key, job.text) } catch (e) { failed[job.word] = e?.message || 'не получилось озвучить' }
      }
      return failed
    }
    // Кончились кредиты у аккаунта Пита — вопрос «занять у Мии?» и повтор только упавшего (shared/lib/ttsBorrowAsk.js)
    const failed = await borrow(await pass(rows), words => pass(rows.filter(r => words.includes(r.word))))
    setErrors(prev => { const next = { ...prev }; for (const r of rows) delete next[r.word]; return { ...next, ...failed } })
    setBusy(null)
  }, [generate, lib, borrow])

  const play = useCallback(url => {
    if (!url) return
    audio.current?.pause()
    audio.current = new Audio(url)
    audio.current.play().catch(() => {})
  }, [])

  return { lib, busy, errors, voice, play }
}
