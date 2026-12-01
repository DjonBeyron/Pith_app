import { useCallback, useEffect, useRef, useState } from 'react'
import { dlog } from './dialogLog.js'

// Прогрев озвучки диалога (журнал с iPhone, v3.3.411: файл Мии грузился ~1 с после старта реплики, а страховка конца реплики срабатывала раньше конца звука и обрывала её):
// пока идёт чат перед сценой, все файлы озвучки скачиваются в blob (по 4 параллельно) — сцена получает локальные ссылки (audioSrcOf у SceneRenderer), реплики играют сразу.
// Не вышло скачать (CORS, сеть) — файл играет по прямой ссылке, как раньше. blob-ссылки освобождаются при уходе. srcOf(url) → blob-ссылка | null.
const PARALLEL = 4

export function useVoiceWarm(voice) {
  const map = useRef(new Map())
  const [done, setDone] = useState(0)
  useEffect(() => {
    const urls = [...new Set(Object.values(voice ?? {}).map(v => v?.url).filter(Boolean))].filter(u => !map.current.has(u))
    if (!urls.length) return undefined
    let live = true
    const t0 = Date.now()
    const queue = [...urls]
    async function worker() {
      while (live && queue.length) {
        const url = queue.shift()
        try {
          const res = await fetch(url)
          if (!res.ok) continue
          const blob = await res.blob()
          if (live) { map.current.set(url, URL.createObjectURL(blob)); setDone(n => n + 1) }
        } catch { /* CORS / сеть: этот файл поиграет по прямой ссылке */ }
      }
    }
    Promise.all(Array.from({ length: Math.min(PARALLEL, urls.length) }, worker)).then(() => { if (live) dlog('warm', { files: map.current.size, of: urls.length, ms: Date.now() - t0 }) })
    return () => { live = false }
  }, [voice])
  useEffect(() => () => { map.current.forEach(u => URL.revokeObjectURL(u)); map.current.clear() }, [])
  const srcOf = useCallback(url => map.current.get(url) ?? null, [])
  return { srcOf, warmed: done }
}
