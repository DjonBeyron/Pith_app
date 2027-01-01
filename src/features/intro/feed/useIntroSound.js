import { useCallback, useLayoutEffect, useState, useSyncExternalStore } from 'react'
import { useSceneNeedsGesture } from '../../feed/scene/useSceneNeedsGesture.js'
import { blessedSceneVoice, subscribeSceneVoice } from '../../feed/scene/sceneVoiceEl.js'
import { setSceneAudioOverride, releaseSceneAudioOverride } from '../../scene/v2/sceneAudioUnlock.js'
import { sceneVoiced } from './introScene.js'

// Звук слайда Пита: слышно ли реплику сейчас — от этого зависят субтитры, круг и рот.
//  · audible — звук ленты включён и дойдёт до ушей: вне iOS всегда; на iOS — когда аудио сцен открыто тапом по сцене ИЛИ есть запасной
//    элемент, открытый жестом включения звука на видео (feed/scene/sceneVoiceEl.js) — он подставляется плееру сцен, пока слайд активен;
//  · subs — субтитр нужен: реплику не слышно (звук выключен, закрыт на iOS, либо именно эта реплика не озвучена);
//  · once — со звуком сцена идёт один раз и Пит остаётся жить молча; без звука — по кругу, как немой ролик с субтитрами.
export function useIntroSound({ scene, active, soundOn }) {
  const locked = useSceneNeedsGesture() // iOS: аудио сцен ещё не открыто жестом на сцене
  const spare = useSyncExternalStore(subscribeSceneVoice, blessedSceneVoice, () => null)
  const own = active && soundOn && locked ? spare : null
  useLayoutEffect(() => {
    if (!own) return undefined
    setSceneAudioOverride(own)
    return () => { try { own.pause() } catch { /* ignore */ } releaseSceneAudioOverride(own) }
  }, [own])
  const [index, setIndex] = useState(0)
  const onSceneState = useCallback(st => setIndex(st.index ?? 0), [])
  const audible = soundOn && (!locked || !!own)
  const lineVoiced = !!scene?.timeline?.[index]?.audioUrl
  return { audioOpen: !!own, subs: !(audible && lineVoiced), once: audible && sceneVoiced(scene), onSceneState }
}
