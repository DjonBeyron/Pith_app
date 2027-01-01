import { useRef, useState } from 'react'
import { fdbg } from '../../shared/lib/feedDebug.js'
import { trackDedup } from '../../shared/lib/analytics/trackDedup.js'
import { FEED_SOUND } from '../../shared/lib/analytics/eventNames.js'
import { unlockSceneAudioFromVideoGesture } from '../scene/v2/sceneAudioUnlock.js'
import { blessSceneVoice } from './scene/sceneVoiceEl.js'
import { strace } from '../../shared/lib/soundGestureTrace.js'
import { pLog } from '../../shared/lib/debug.js'

// Звук ленты: первый тап по чипу включает его для всех слайдов и
// запоминается между запусками. Если при холодном старте iOS заблокирует
// автозвук — слайд сообщит (onSoundBlocked), вернём чип
const EVER_KEY = 'pithy_sound_ever_v1' // включал ли звук хоть раз за всё время (не сбрасывается при выключении)

export function useFeedSound() {
  const [soundOn, setSoundOnState] = useState(() => localStorage.getItem('pithy_sound_v1') === '1')
  // Новый пользователь (звук не включал ни разу) — чип «Включить звук» висит
  // постоянно, пока звук выключен, чтобы точно заметили. Как только включил
  // хоть раз — дальше он «в курсе» фичи, и чип всплывает только на паузе
  // (см. условие рендера ниже), не мешая обычному просмотру
  const [soundEverOn, setSoundEverOn] = useState(() => localStorage.getItem(EVER_KEY) === '1')
  function setSoundOn(on) {
    setSoundOnState(on)
    if (on) {
      localStorage.setItem('pithy_sound_v1', '1')
      if (!soundEverOn) {
        setSoundEverOn(true)
        localStorage.setItem(EVER_KEY, '1')
      }
    } else {
      localStorage.removeItem('pithy_sound_v1')
    }
  }
  // Пользователь тапнул чип хотя бы раз — дальше автоблок звука на
  // пересозданных <video> соседних слайдов (без прямого жеста) не должен
  // откатывать его выбор, иначе звук гаснет сам через пару видео
  // Ref — для мгновенной проверки в handleSoundBlocked (без ожидания ре-рендера);
  // state — чтобы жест форсил ре-рендер и пересчёт soundReady (нужно, когда
  // soundOn уже был true из localStorage: setSoundOn(true) тогда no-op)
  const soundGestureRef = useRef(false)
  const [soundGesture, setSoundGesture] = useState(false)
  function handleSoundOn() {
    fdbg('sound: user tapped chip')
    // Аудио сцен (общий <audio> + speechSynthesis, sceneAudioUnlock.js) тем же жестом открываем только вне iOS: на iOS
    // это могло глушить <video> — там их открывает первый жест на слайде-сцене (SCENE_AUDIO_EAGER_UNLOCK)
    strace('handleSoundOn: состояние звука включено')
    pLog(`[sound] звук ленты: ВКЛЮЧЁН жестом (был ${soundOn ? 'включён' : 'выключен'}, жест в этой сессии ${soundGesture ? 'уже был' : 'первый'})`)
    // Звук ленты — один переключатель на все слайды: на iOS этим же жестом открывается запасной приглушённый <video> под голос ВСЕХ слайдов-сцен (scene/sceneVoiceEl.js, useFeedSceneVoice.js)
    if (!unlockSceneAudioFromVideoGesture()) blessSceneVoice()
    // Аналитика: только реальное включение (звук ещё не играл в этой сессии), повтор в 1,5 с не пишем
    if (!(soundOn && soundGesture)) trackDedup(FEED_SOUND, { on: true }, 'on')
    soundGestureRef.current = true
    setSoundGesture(true)
    setSoundOn(true)
  }
  // Тап по чипу «Выключить звук», который показывается поверх паузы —
  // жест уже был дан раньше (soundGestureRef не трогаем), просто гасим звук
  function handleSoundOff() {
    fdbg('sound: user muted from pause overlay')
    pLog('[sound] звук ленты: ВЫКЛЮЧЕН пользователем')
    trackDedup(FEED_SOUND, { on: false }, 'off')
    setSoundOn(false)
  }
  function handleSoundBlocked() {
    if (soundGestureRef.current) {
      fdbg('sound: blocked ignored (gesture already given)')
      return
    }
    fdbg('sound: blocked → откат soundOn=false')
    pLog('[sound] звук ленты: браузер не дал автозвук на старте → выключен до жеста')
    setSoundOn(false)
  }
  // Реально играть со звуком можно только после жеста пользователя В ЭТОЙ сессии
  // — иначе браузер блокирует play() и первое видео виснет стоп-кадром. Поэтому
  // на холодном старте (жеста не было), даже если звук включён в настройках,
  // ленте передаём «беззвучно»: видео автоматически играет muted, а на слайде
  // виден чип «Включить звук». Первый тап по чипу/видео = жест → звук включается.
  // Сохранённый выбор soundOn при этом не теряется (без блока откат не сработает).
  const soundReady = soundOn && soundGesture

  return { soundOn, soundReady, soundEverOn, soundGestureRef, handleSoundOn, handleSoundOff, handleSoundBlocked }
}
