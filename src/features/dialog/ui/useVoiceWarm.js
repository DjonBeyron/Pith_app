import { useCallback, useEffect, useRef, useState } from 'react'
import { dlog } from './dialogLog.js'
import { requestVoiceEnv, dropVoiceEnv } from '../../../shared/lib/voiceEnv.js'

// Прогрев озвучки диалога (журнал с iPhone, v3.3.411: файл Мии грузился ~1 с после старта реплики, а страховка конца реплики срабатывала раньше конца звука и обрывала её):
// пока идёт чат перед сценой, все файлы озвучки скачиваются в blob (по 4 параллельно) — сцена получает локальные ссылки (audioSrcOf у SceneRenderer), реплики играют сразу.
// Не вышло скачать (CORS, сеть) — файл играет по прямой ссылке, как раньше. blob-ссылки освобождаются при уходе. srcOf(url) → blob-ссылка | null.
const PARALLEL = 4

export function useVoiceWarm(voice, first = null) { // first — адреса реплик репетиции в порядке урока: качаются сразу после реплик чата (журнал владельца 2026-12-18: реплика шла «по сети» и зависала)
  const map = useRef(new Map())
  const [done, setDone] = useState(0)
  useEffect(() => {
    const at = new Map((first ?? []).map((u, i) => [u, i]))
    const rank = v => (at.has(v.url) ? 1 + at.get(v.url) / 1e4 : v.who === 'pit' ? 0 : 2) // чат Пита → репетиция по порядку → сцена
    const urls = [...new Set(Object.values(voice ?? {}).filter(v => v?.url).sort((a, b) => rank(a) - rank(b)).map(v => v.url))].filter(u => !map.current.has(u)) // сначала Пит: его кружок звучит первым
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
          if (!live) continue
          const src = URL.createObjectURL(blob)
          map.current.set(url, src); setDone(n => n + 1)
          requestVoiceEnv([url, src], () => blob.arrayBuffer(), { keep: () => map.current.get(url) === src }) // огибающая громкости: рот по звуку (voiceEnv.js); по одному файлу за раз, кружок — вне очереди (pitScene.warmCircleEnv)
        } catch { /* CORS / сеть: этот файл поиграет по прямой ссылке */ }
      }
    }
    Promise.all(Array.from({ length: Math.min(PARALLEL, urls.length) }, worker)).then(() => { if (live) dlog('warm', { files: map.current.size, of: urls.length, ms: Date.now() - t0 }) })
    return () => { live = false }
  }, [voice, first])
  useEffect(() => () => { map.current.forEach((u, url) => { URL.revokeObjectURL(u); dropVoiceEnv([url, u]) }); map.current.clear() }, [])
  const srcOf = useCallback(url => map.current.get(url) ?? null, [])
  return { srcOf, warmed: done }
}
