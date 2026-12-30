import { useCallback, useEffect, useRef, useState } from 'react'
import { cachedWordAudio, subscribeWordAudio } from '../../../shared/lib/wordAudio/wordAudioApi.js'
import { generateWordAudio } from '../../../shared/lib/wordAudio/wordAudioGenerate.js'
import { voiceJobs } from './ladderOwn.js'
import { retryOnBorrow } from '../../../shared/lib/ttsBorrowAsk.js'

// Озвучка своих слов лесенки прямо из формы — тем же путём, каким админка озвучивает слова и переводы «Встряхни память»
// (shared/lib/wordAudio/wordAudioGenerate.js: ElevenLabs, голос Пита → R2 → библиотека word_audio). Слово — ключ слова,
// перевод — ключ `ru:перевод`. Библиотека общая: озвученное один раз годится и уроку, и игре, и повторно не озвучивается.
// → { lib (свежая библиотека), busy (какое слово озвучивается | null), progress: { done, total } (записей озвучено / всего в этом запуске),
//     errors: { слово: текст }, voice(rows), play(url | [url, url] — подряд: слово, затем перевод) }
export function useLadderVoice({ generate = generateWordAudio, borrow = retryOnBorrow } = {}) {
  const [lib, setLib] = useState(() => cachedWordAudio())
  const [busy, setBusy] = useState(null)
  const [errors, setErrors] = useState({})
  const [progress, setProgress] = useState({ done: 0, total: 0 })
  const audio = useRef(null)
  useEffect(() => subscribeWordAudio(setLib), [])
  useEffect(() => () => { audio.current?.pause() }, [])

  const voice = useCallback(async rows => {
    const pass = async list => { // один прогон: что упало — { слово: текст ошибки }
      const failed = {}, jobs = voiceJobs(list, cachedWordAudio() ?? lib)
      setProgress({ done: 0, total: jobs.length })
      for (const [i, job] of jobs.entries()) {
        setBusy(job.word)
        try { await generate(job.key, job.text) } catch (e) { failed[job.word] = e?.message || 'не получилось озвучить' }
        setProgress({ done: i + 1, total: jobs.length })
      }
      return failed
    }
    // Кончились кредиты у аккаунта Пита — вопрос «занять у Мии?» и повтор только упавшего (shared/lib/ttsBorrowAsk.js)
    const failed = await borrow(await pass(rows), words => pass(rows.filter(r => words.includes(r.word))))
    setErrors(prev => { const next = { ...prev }; for (const r of rows) delete next[r.word]; return { ...next, ...failed } })
    setBusy(null)
  }, [generate, lib, borrow])

  const play = useCallback(url => {
    const queue = (Array.isArray(url) ? url : [url]).filter(Boolean)
    const next = () => {
      const src = queue.shift()
      if (!src) return
      audio.current?.pause()
      const a = audio.current = new Audio(src)
      a.onended = () => { if (audio.current === a) next() } // дальше по очереди, если не начали слушать другое
      a.play().catch(() => {})
    }
    next()
  }, [])

  return { lib, busy, progress, errors, voice, play }
}
