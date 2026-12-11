import { useState, useEffect, useCallback, useRef } from 'react'
import { listWordAudio, cachedWordAudio, subscribeWordAudio, saveWordAudio, deleteWordAudio } from '../../../shared/lib/wordAudio/wordAudioApi.js'
import { scanAllLessons, subscribeWordScan, lessonWords, allLessonWords, wordScanReady } from '../../../shared/lib/wordAudio/wordAudioScan.js'
import { getElevenLabsQuota } from '../../../shared/lib/ttsApi.js'
import { generateWordAudio } from '../../../shared/lib/wordAudio/wordAudioGenerate.js'
import { probeAudioDuration } from '../../../shared/lib/audioUtils.js'
import { runWordBatch } from '../../../shared/lib/wordAudio/wordAudioBatch.js'

// Состояние меню 🔊 «Озвучка слов» в канвасе: библиотека (word_audio),
// слова открытого урока и всех уроков (wordAudioScan.js), очередь генерации
// через ElevenLabs. Генерация — ПОСЛЕДОВАТЕЛЬНО, по одному слову: параллель
// упирается в лимит запросов ElevenLabs и мешает показать честный прогресс.
// Каждое готовое слово сразу уезжает в R2 + базу — остановка на середине
// ничего не теряет.
export function useWordAudioLibrary(lessonId) {
  const [lib,   setLib]   = useState(() => cachedWordAudio())
  const [, bump]          = useState(0)
  const [quota, setQuota] = useState(null)
  const [busy,  setBusy]  = useState(null)   // { key, done, total } — идёт генерация
  const [errors, setErrors] = useState({})   // key → текст ошибки
  const cancelRef = useRef(false)

  useEffect(() => {
    listWordAudio()
    if (!wordScanReady()) scanAllLessons()
    getElevenLabsQuota().then(setQuota).catch(() => {})
    const u1 = subscribeWordAudio(setLib)
    const u2 = subscribeWordScan(() => bump(n => n + 1))
    return () => { u1(); u2() }
  }, [])

  const refreshScan = useCallback(() => scanAllLessons(true), [])

  // items — [{ key, text }]; идёт по очереди, ошибки копятся по словам (сбой одного не останавливает остальные).
  // «Переозвучить всё» — те же items, но все: прежний файл стирает saveWordAudio после записи нового
  async function generateMany(items) {
    if (busy || !items.length) return
    cancelRef.current = false
    setBusy({ key: items[0].key, done: 0, total: items.length })
    const { failed } = await runWordBatch(items, {
      generate: generateWordAudio,
      isCancelled: () => cancelRef.current,
      onStep: (key, done, total) => setBusy({ key, done, total }),
    })
    setErrors(prev => {
      const n = { ...prev }
      for (const { key } of items) delete n[key]
      return { ...n, ...failed }
    })
    setBusy(null)
    getElevenLabsQuota().then(setQuota).catch(() => {})
  }

  function cancel() { cancelRef.current = true }

  // Файл админа вместо TTS (или поверх него)
  async function uploadOne(key, text, file) {
    const url = URL.createObjectURL(file)
    const duration = await probeAudioDuration(url).catch(() => null)
    URL.revokeObjectURL(url)
    try {
      await saveWordAudio({ key, text, blob: file, duration, source: 'upload' })
      setErrors(e => { if (!e[key]) return e; const n = { ...e }; delete n[key]; return n })
    } catch (e) {
      setErrors(prev => ({ ...prev, [key]: e.message }))
    }
  }

  async function remove(key) {
    try { await deleteWordAudio(key) } catch (e) { setErrors(prev => ({ ...prev, [key]: e.message })) }
  }

  return {
    lib, quota, busy, errors,
    thisLesson: lessonWords(lessonId),
    allLessons: allLessonWords(),
    scanReady: wordScanReady(),
    refreshScan, generateMany, cancel, uploadOne, remove,
  }
}
