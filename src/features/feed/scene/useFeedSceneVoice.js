import { useEffect, useLayoutEffect, useSyncExternalStore } from 'react'
import { useSceneNeedsGesture } from './useSceneNeedsGesture.js'
import { blessedSceneVoice, subscribeSceneVoice, sceneVoiceWhy } from './sceneVoiceEl.js'
import { setSceneAudioOverride, releaseSceneAudioOverride, sceneAudioUnlocked } from '../../scene/v2/sceneAudioUnlock.js'
import { sceneTrace } from '../../scene/v2/sceneTrace.js'

// Звук ленты — ОДИН переключатель на все слайды: включили на ролике, на слайде Пита или на слайде-сцене — звучит везде, чип «Включить
// звук» больше нигде не висит. На iOS общий <audio> сцен жестом на видео не открывается (sceneAudioUnlock.js), поэтому активный
// слайд-сцена ленты подставляет плееру запасной элемент, открытый тем же жестом включения звука (sceneVoiceEl.js).
//  · open    — плеер сцен сейчас звучит через запасной элемент;
//  · blocked — звук ленты включён, а открыть аудио сцен нечем (браузер отказал): только тогда слайд показывает чип поверх включённого звука.
// Вне iOS и после жеста на самой сцене (аудио сцен открыто) ничего не подставляется — общий путь. Вне ленты хук не используется.
/** Чистое правило (для тестов): own — запасной элемент, который слайд подставляет плееру; blocked — нужен чип поверх включённого звука */
export function feedSceneVoice({ active, soundOn, locked, spare }) {
  const own = active && soundOn && locked ? spare ?? null : null
  const blocked = !!soundOn && !!locked && !spare
  return { own, blocked, audible: !!soundOn && !blocked }
}

// passive — только читать состояние (слайд Пита: подставляет и пишет в журнал его SlideScene внутри).
export function useFeedSceneVoice({ active, soundOn, passive = false }) {
  const locked = useSceneNeedsGesture()
  const spare = useSyncExternalStore(subscribeSceneVoice, blessedSceneVoice, () => null)
  const { own, blocked, audible } = feedSceneVoice({ active, soundOn, locked, spare })
  useLayoutEffect(() => {
    if (!own || passive) return undefined
    setSceneAudioOverride(own)
    return () => { try { own.pause() } catch { /* ignore */ } releaseSceneAudioOverride(own) }
  }, [own, passive])
  useEffect(() => {
    if (!active || passive) return
    const how = !soundOn ? 'выключен' : blocked ? `включён, но аудио сцен закрыто (${sceneVoiceWhy()}) → чип «Включить звук»` : own ? 'включён, голос через запасной элемент' : `включён, общий <audio> (открыт жестом=${sceneAudioUnlocked()})`
    sceneTrace(`слайд-сцена ленты: звук ленты ${how}`)
  }, [active, soundOn, blocked, own, passive])
  return { open: !!own, blocked, audible }
}
