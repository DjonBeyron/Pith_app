import { sceneUnlockDeferred } from '../../scene/v2/sceneAudioUnlock.js'
import { strace } from '../../../shared/lib/soundGestureTrace.js'
import { sceneTrace } from '../../scene/v2/sceneTrace.js'

// Голос слайда-сцены на iOS БЕЗ отдельного жеста на сцене. Звук ленты включают жестом на видео, а общий <audio> сцен на iOS этим жестом
// не открывается (sceneAudioUnlock.js SCENE_AUDIO_EAGER_UNLOCK: прогрев тишиной со звуком мог увести аудиосессию у <video>) — сцена шла
// «без звука» до тапа по ней. Здесь тот же приём, что у пула видео (videoPool.unlockAllForSound): в жесте включения звука один запасной
// <video> проигрывается ПРИГЛУШЁННЫМ (аудиосессию не трогает) и получает право звучать дальше.
// Любой слайд-сцена ленты (useFeedSceneVoice.js) подставляет его плееру сцен вместо общего <audio>: звук ленты — один переключатель на все
// слайды. Браузер всё же отказал (NotAllowedError) — элемент не выдаётся: слайд показывает чип «Включить звук», тап по нему открывает
// аудио сцен обычным путём (и для всех остальных слайдов тоже). Вне iOS ничего не создаётся: там жест страницы «липкий».
const SILENCE = 'data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQAAAAA='

let el = null
let rawPlay = null // play() элемента без слежения за отказом (для прогрева в жесте)
let ok = false
let why = 'жеста включения звука ещё не было' // почему элемент не выдаётся (в журнал и DBG)
const subs = new Set()
const emit = () => subs.forEach(fn => fn())
const say = m => { strace(`голос слайдов-сцен: ${m}`); sceneTrace(`голос слайдов-сцен: ${m}`) }
const drop = reason => { if (!ok) return; ok = false; why = reason; say(`${reason} — нужен жест на сцене`); emit() }
const refuse = e => { if (e?.name === 'NotAllowedError') drop('браузер отказал реплике (NotAllowedError)') }
const onSilence = v => String(v?.src ?? '').startsWith('data:audio/wav')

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

/**
 * Зовётся ТОЛЬКО из жеста включения звука ленты (useFeedSound.handleSoundOn). Право звучать элемент получает в момент вызова play() в жесте:
 * отказ — только NotAllowedError; AbortError (реплика уже сменила src) или ошибка самого файла тишины правом не считаются и его не отзывают.
 * Паузу после тишины ставим, только пока на элементе тишина — иначе оборвали бы реплику, стартовавшую сразу за жестом.
 */
export function blessSceneVoice({ deferred = sceneUnlockDeferred, doc = globalThis.document } = {}) {
  if (!doc || !deferred() || ok) return
  try {
    el ??= make(doc)
    el.muted = true
    el.src = SILENCE
    ok = true
    const p = rawPlay()
    say('открыт жестом (приглушённый прогрев)')
    p?.then?.(() => { try { if (onSilence(el)) el.pause() } catch { /* ignore */ } }, e => {
      say(`прогрев: ${e?.name ?? e}`)
      if (e?.name === 'NotAllowedError') drop('браузер отказал в самом жесте (NotAllowedError)')
    })
  } catch (e) { ok = false; why = `ошибка создания: ${e?.name ?? e}` }
  emit()
}

/** Открытый жестом элемент или null (не открывали / браузер отказал) */
export const blessedSceneVoice = () => (ok ? el : null)
/** Почему элемент не выдаётся (для журнала); открыт — null */
export const sceneVoiceWhy = () => (ok ? null : why)
export function subscribeSceneVoice(fn) { subs.add(fn); return () => subs.delete(fn) }

/** Для тестов */
export function resetSceneVoice() { try { el?.remove() } catch { /* ignore */ } el = null; rawPlay = null; ok = false; why = 'жеста включения звука ещё не было'; emit() }
