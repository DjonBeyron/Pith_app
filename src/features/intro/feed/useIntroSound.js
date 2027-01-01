import { useCallback, useEffect, useState } from 'react'
import { useFeedSceneVoice } from '../../feed/scene/useFeedSceneVoice.js'
import { sceneTrace } from '../../scene/v2/sceneTrace.js'
import { sceneVoiced } from './introScene.js'

// Звук слайда Пита: слышно ли реплику сейчас — от этого зависят субтитры, круг и рот.
//  · audible — звук ленты включён и дойдёт до ушей (общий переключатель ленты, feed/scene/useFeedSceneVoice.js);
//  · subs — субтитр нужен: реплику не слышно — звук выключен или закрыт, реплика не озвучена, её файл НЕ ЗАВЁЛСЯ (сцена доигрывает её
//    по времени) либо звук не пошёл за LATE_MS. Пит никогда не стоит молча без текста;
//  · once — со звуком сцена идёт один раз и Пит остаётся жить молча; без звука — по кругу, как немой ролик с субтитрами;
//  · waitMs — сколько плеер ждёт начала звука реплики: здесь коротко (повтор, потом реплика идёт субтитром), сцена не висит.
// Журнал (для «📤 лог»): подход к слайду, сколько реплик озвучено, каждая реплика и чем она идёт, опоздание звука.
export const LATE_MS = 900
export const WAIT_MS = 2500
const ZERO = { index: 0, run: 0, anchor: 0, heard: false, mode: 'timer', status: 'idle' }

/** Состояние реплики из событий режиссёра: heard — её файл реально зазвучал (якорь вырос в этом запуске); новый запуск — заново «не слышно» */
export function lineState(p, s) {
  const fresh = s.run !== p.run
  const heard = fresh ? false : p.heard || s.anchor !== p.anchor
  const index = s.index ?? 0
  return !fresh && heard === p.heard && s.mode === p.mode && s.status === p.status && index === p.index ? p : { index, run: s.run, anchor: s.anchor, heard, mode: s.mode, status: s.status }
}

/** Нужен ли субтитр. late — звук этой реплики не пошёл за LATE_MS. Сцена со звуком доиграла — текста нет (Пит живёт молча) */
export function introSubs({ audible, lineVoiced, once, st, late }) {
  if (st.status === 'ended' && once) return false
  return !(audible && lineVoiced) || st.mode === 'timer' || (!st.heard && !!late)
}

export function useIntroSound({ scene, active, soundOn }) {
  const { audible, open } = useFeedSceneVoice({ active, soundOn, passive: true })
  const [st, setSt] = useState(ZERO)
  const onSceneState = useCallback(s => setSt(p => lineState(p, s)), [])
  const line = scene?.timeline?.[st.index]
  const lineVoiced = !!line?.audioUrl
  const once = audible && sceneVoiced(scene)
  const playing = active && st.status === 'playing'
  const waiting = playing && audible && lineVoiced && !st.heard && st.mode !== 'timer'
  const [lateRun, setLateRun] = useState(-1)
  useEffect(() => {
    if (!waiting) return undefined
    const t = setTimeout(() => { sceneTrace(`слайд Пита: реплика ${st.index} — звук не пошёл за ${LATE_MS} мс → субтитр`); setLateRun(st.run) }, LATE_MS)
    return () => clearTimeout(t)
  }, [waiting, st.run, st.index])
  const total = scene?.timeline?.length ?? 0, voicedN = scene?.timeline?.filter(l => l.audioUrl).length ?? 0
  useEffect(() => {
    if (active && scene) sceneTrace(`слайд Пита: на экране (${scene.id}), озвучено ${voicedN} из ${total} реплик, звук ленты=${soundOn}, слышно=${audible}, запасной элемент=${open}, один раз=${once}`)
  }, [active, scene, voicedN, total, soundOn, audible, open, once])
  useEffect(() => {
    if (!active || st.status === 'idle') return
    if (st.status !== 'playing') { sceneTrace(`слайд Пита: сцена ${st.status} на реплике ${st.index}`); return }
    sceneTrace(`слайд Пита: реплика ${st.index + 1}/${total} (запуск ${st.run}) — ${!lineVoiced ? 'не озвучена, субтитр' : !audible ? 'без звука, субтитр' : st.mode === 'timer' ? 'файл не завёлся → субтитр, по времени' : st.heard ? 'зазвучала' : 'ждёт звук'}`)
  }, [active, st.status, st.index, st.run, st.mode, st.heard, lineVoiced, audible, total])
  return { subs: introSubs({ audible, lineVoiced, once, st, late: lateRun === st.run }), once, waitMs: WAIT_MS, onSceneState }
}
