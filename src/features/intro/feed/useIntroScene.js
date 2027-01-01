import { useEffect, useMemo, useState } from 'react'
import { introScene } from './introScene.js'

// Сцена слайда Пита для плеера сцен ленты. Собирается, когда слайд рядом или на экране (warm), уже с озвучкой каталога. Пока озвучка
// не прочитана — сцены нет (фон слайда); это общий кэшируемый запрос настроек реплик, сосед успевает его получить до листания.
// Озвучка перечитывается при КАЖДОМ подходе к слайду (из кэша — мгновенно): реплики озвучили в админке в этой же сессии — слайд это
// увидит, а не останется со сценой без звука. Сцена пересобирается, только если озвучка действительно изменилась (иначе режиссёр
// перезапускался бы зря). → сцена | null
export function useIntroScene(variant, warm, load = null) {
  const [voice, setVoice] = useState(null) // null — ещё не читали; { key, map } — озвученные реплики (map может быть пустым)
  useEffect(() => {
    if (!warm) return undefined
    let live = true
    const put = v => { const map = v ?? {}, key = JSON.stringify(map); if (live) setVoice(p => (p?.key === key ? p : { key, map })) }
    const job = load ? load() : import('./introSceneVoice.js').then(m => m.loadSceneVoice())
    job.then(put).catch(() => put({}))
    return () => { live = false }
  }, [warm, load])
  return useMemo(() => (voice ? introScene(variant, voice.map) : null), [variant, voice])
}
