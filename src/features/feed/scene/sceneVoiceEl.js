import { sceneUnlockDeferred } from '../../scene/v2/sceneAudioUnlock.js'
import { strace } from '../../../shared/lib/soundGestureTrace.js'

// Голос слайда-сцены на iOS БЕЗ отдельного жеста на сцене. Звук ленты включают жестом на видео, а общий <audio> сцен на iOS этим жестом
// не открывается (sceneAudioUnlock.js SCENE_AUDIO_EAGER_UNLOCK: прогрев тишиной со звуком мог увести аудиосессию у <video>) — сцена шла
// «без звука» до тапа по ней. Здесь тот же приём, что у пула видео (videoPool.unlockAllForSound): в жесте включения звука один запасной
// <video> проигрывается ПРИГЛУШЁННЫМ (аудиосессию не трогает) и получает право звучать дальше. Слайд Пита (intro/feed/useIntroSound.js)
// подставляет его плееру сцен вместо общего <audio>. Браузер всё же отказал (NotAllowedError) — элемент больше не выдаётся: слайд
// возвращается к обычному пути (чип «Включить звук», тап по сцене). Вне iOS ничего не создаётся: там жест страницы «липкий».
const SILENCE = 'data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQAAAAA='

let el = null
let rawPlay = null // play() элемента без слежения за отказом (для прогрева в жесте)
let ok = false
const subs = new Set()
const emit = () => subs.forEach(fn => fn())
const refuse = e => { if (e?.name === 'NotAllowedError' && ok) { ok = false; strace('голос слайда-сцены: браузер отказал — нужен жест на сцене'); emit() } }

function make(doc) {
  const v = doc.createElement('video')
  v.setAttribute('playsinline', '')
  v.preload = 'auto'
  v.style.cssText = 'position:absolute;left:-9999px;top:0;width:1px;height:1px'
  rawPlay = v.play.bind(v)
  v.play = () => { const p = rawPlay(); p?.catch?.(refuse); return p } // отказ автозапуска виден слайду (подписка ниже)
  doc.body.appendChild(v)
  return v
}

/** Зовётся ТОЛЬКО из жеста включения звука ленты (useFeedSound.handleSoundOn) */
export function blessSceneVoice({ deferred = sceneUnlockDeferred, doc = globalThis.document } = {}) {
  if (!doc || !deferred() || ok) return
  try {
    el ??= make(doc)
    el.muted = true
    el.src = SILENCE
    ok = true
    const p = rawPlay()
    p?.then?.(() => { try { el.pause() } catch { /* ignore */ } }, () => { ok = false; emit() })
  } catch { ok = false }
  emit()
}

/** Открытый жестом элемент или null (не открывали / браузер отказал) */
export const blessedSceneVoice = () => (ok ? el : null)
export function subscribeSceneVoice(fn) { subs.add(fn); return () => subs.delete(fn) }

/** Для тестов */
export function resetSceneVoice() { try { el?.remove() } catch { /* ignore */ } el = null; rawPlay = null; ok = false; emit() }
