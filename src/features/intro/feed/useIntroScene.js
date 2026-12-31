import { useEffect, useMemo, useState } from 'react'
import { introScene } from './introScene.js'

// Сцена слайда Пита для плеера сцен ленты. Собирается, когда слайд рядом или на экране (warm), и ОДИН раз — уже с озвучкой
// каталога (иначе смена сцены посреди реплики перезапустила бы режиссёра). Пока озвучка не прочитана — сцены нет (фон слайда);
// это один общий кэшируемый запрос настроек реплик, сосед успевает его получить до листания. → сцена | null
export function useIntroScene(variant, warm, load = null) {
  const [voice, setVoice] = useState(null) // null — ещё не читали; объект — озвученные реплики (может быть пустым)
  useEffect(() => {
    if (!warm || voice) return undefined
    let live = true
    const job = load ? load() : import('./introSceneVoice.js').then(m => m.loadSceneVoice())
    job.then(v => { if (live) setVoice(v ?? {}) }).catch(() => { if (live) setVoice({}) })
    return () => { live = false }
  }, [warm, voice, load])
  return useMemo(() => (voice ? introScene(variant, voice) : null), [variant, voice])
}
