import { pLog } from './debug.js'
import { traceSoundRequest, traceSoundStarted, traceSoundFailed } from './soundTrace.js'
import { onLessonOpenChange, isLessonOpen } from './lessonOpen.js'
import { resetPrimed } from './primedAudio.js'
import { APP_VERSION } from './version.js'
import { getSoundVolume, onSoundVolumeChange, needsGain, loadGainBuffer, playWithGain, gainBufferReady } from './soundVolume.js'
import * as copies from './soundCopies.js'
import { suppressSound, isMicBusy, silenceReasons } from './soundQuiet.js'
import { createTracked } from './audioContextRegistry.js'
import { logSound, logElementSound } from './soundLog.js' // диагностика: любое воспроизведение страницей пишется в кольцо soundLog.js (корреляция с «глухим» микрофоном)

// Громкость звуков интерфейса — глобальная настройка админа (audioSettings.js →
// soundVolume.js). Экспорт — для админского блока и тестов
export { getSoundVolume, setSoundVolumes, volumeUnsupported, canBoostPlay, VOLUME_MAX } from './soundVolume.js'

// Адрес звука с версией приложения: файлы кэшируются на сутки (vercel.json),
// и после замены звука телефон играл старый из кэша — новая версия = новый
// адрес, перечитывается ровно один раз после деплоя
export const soundUrl = name => `/sounds/${name}.mp3?v=${APP_VERSION}`

// Hybrid approach for iOS (CriOS) compatibility:
// - AudioContext.resume() in gesture handler properly unlocks the page for all audio.
// - HTMLAudioElement for actual playback — uses iOS 'playback' audio category (speaker output).
//   Web Audio API uses 'soloAmbient' category on iOS, which outputs to earpiece / plays silently.
// - After ctx.resume() in gesture, HTMLAudioElement.play() from setTimeout is instant.

let ctx = null
export const soundCtxState = () => ctx?.state ?? null // состояние общего контекста звуков (диагностика, soundDiag.js)
const htmlCache = {}
// Элементы, которые playSound создал САМ (кэш был пуст) — то есть вне жеста.
// Такой элемент не «разрешённый»: при ближайшем жесте его заменяет свежий из
// preloadSounds (см. там)
const lateMade = new Set()

// Контекст нужен только для разблокировки звука жестом в начале урока
// (unlockAudio). После урока он оставался в running и держал аудиосессию
// системы активной — на паузу; следующий урок снова разбудит его жестом
onLessonOpenChange(open => {
  if (open) return
  disarmGesture()
  if (ctx && ctx.state === 'running') ctx.suspend().catch(() => {})
})

// Прерывание аудиосессии iOS (отключились Bluetooth-наушники, звонок):
// контекст уходит в WebKit-состояние 'interrupted', а каждый СУЩЕСТВУЮЩИЙ
// <audio> помечается прерванным — его play() дальше молча ничего не делает,
// и «конец прерывания» при смене маршрута может не прийти вовсе. Жалоба с
// iPhone: после переподключения наушников звуки интерфейса пропали до
// перезагрузки страницы — элементы в htmlCache создаются один раз. Поэтому:
// кэш выбрасываем, прогретый элемент таблиц тоже, а на ближайшем касании в
// уроке резюмим контекст И пересоздаём элементы ПРЯМО В ЖЕСТЕ (onGesture →
// preloadSounds): так же, как при старте урока, — это проверенный путь.
// Элемент, созданный в playSound вне жеста, на iOS стартует с задержкой
// ~700 мс, а то и вовсе без разрешения
const interruptListeners = new Set()
// Подписка на прерывание аудиосессии: слова урока (wordAudioPlayer.js) держат СВОИ <audio>, и после прерывания они такие же мёртвые
export function onAudioInterrupted(cb) { interruptListeners.add(cb); return () => interruptListeners.delete(cb) }

function onCtxStateChange() {
  pLog(`[sound] AudioContext state → ${ctx.state}`)
  if (ctx.state !== 'interrupted') return
  evictAll('прерывание аудиосессии')
  resetPrimed()
  for (const cb of interruptListeners) { try { cb() } catch { /* подписчик не должен ломать сброс */ } }
  if (isLessonOpen()) armGesture()
}

// Реестр закрыл контекст сам (обновление аудиосессии / возврат из фона): элементы тоже могли умереть — кэш выбрасываем, в уроке пересоздадим на ближайшем касании
function onRegistryClose(c) {
  c.onstatechange = null
  if (ctx !== c) return
  ctx = null; evictAll('контекст закрыт: обновление аудиосессии'); resetPrimed()
  if (isLessonOpen()) armGesture()
}

let gestureArmed = false
// Тап по микрофону «Сказать фразу» (data-no-unlock) разблокировкой звука не пользуемся: она ставит аудиосессию в игру ровно в
// момент старта записи. Слушатель остаётся взведённым — сработает на ближайший другой жест
function onGesture(e) {
  if (e?.target?.closest?.('[data-no-unlock]')) return
  if (isMicBusy()) return // идёт запись голоса / вкладка «Голос»: разблокировку не запускаем, слушатель остаётся до ближайшего другого касания
  disarmGesture(); preloadSounds(); unlockAudio()
}
function armGesture() {
  if (gestureArmed || typeof document === 'undefined') return
  gestureArmed = true
  document.addEventListener('pointerdown', onGesture, true)
  document.addEventListener('touchend', onGesture, true)
}
function disarmGesture() {
  if (!gestureArmed) return
  gestureArmed = false
  document.removeEventListener('pointerdown', onGesture, true)
  document.removeEventListener('touchend', onGesture, true)
}

// message-in — новое сообщение в чате; answer-correct/wrong — ответ в
// упражнении (выбор слова, собери фразу, таблица, составь предложение,
// напечатай слово, выбери фото); pin-message — закреп; typing-1/2 — «учитель
// печатает» (второй тише, при затянувшемся ожидании файлов); xp-gain —
// начисление XP в уроке и каждый прилёт шарика в XP-бар итогов; level-up —
// новый уровень везде, где он случается (итоги урока/повторения, награда
// серии); lesson-locked — окно «Как открыть уроки» по тапу на закрытый урок
export const ALL_SOUNDS = ['message-in', 'answer-correct', 'answer-wrong', 'pin-message', 'typing-1', 'typing-2', 'xp-gain', 'level-up', 'lesson-locked']

// Прогрев файлов при старте приложения: обычный fetch кладёт mp3 в HTTP-кэш
// (iOS без жеста не грузит медиа-элементы, а fetch — грузит); к первому
// жесту preloadSounds() создаёт Audio уже из кэша, без похода в сеть.
// Зовётся из App.jsx с задержкой, чтобы не толкаться с первым видео ленты
export function warmSoundFiles() {
  if (typeof fetch !== 'function') return
  for (const name of ALL_SOUNDS) fetch(soundUrl(name), { cache: 'force-cache' }).catch(() => {})
}

// Call during lesson warmup (no gesture needed).
// Creates AudioContext (suspended) + HTMLAudioElements preloaded into memory.
// opts.context === false (возврат из финала-диалога в чат, chatAudioBack.js): только элементы <audio>, AudioContext НЕ создаётся — иначе новый контекст появляется раньше, чем закрылись
// контексты игры, и iPhone не сбрасывает сессию записи (вывод тихий). Без параметра — как всегда
export function preloadSounds(opts) {
  // Созданное вне жеста (playSound при пустом кэше после прерывания) меняем
  // на свежее — мы сейчас, как правило, внутри жеста
  if (lateMade.size) { lateMade.forEach(n => delete htmlCache[n]); lateMade.clear() }
  if (opts?.context !== false && (!ctx || ctx.state === 'closed')) { // реестр страницы (обновление аудиосессии после фона закрывает ВСЕ контексты — gameAudioRenew.js): тогда кэш выбрасывается, новый контекст — здесь, при следующем жесте
    ctx = createTracked('sounds', undefined, { Ctor: window.AudioContext || window.webkitAudioContext, onClose: onRegistryClose })
    logSound('audiocontext', 'create')
    ctx.onstatechange = onCtxStateChange
    pLog(`[sound] AudioContext created state=${ctx.state}`)
  }
  ALL_SOUNDS.forEach(name => {
    if (htmlCache[name]) return
    const a = new Audio(soundUrl(name))
    a.preload = 'auto'
    a.load()
    htmlCache[name] = a
    pLog(`[sound] preload ${name}`)
  })
  copies.makeElements()
  warmGainBuffers()
}

/** Копии звуков в памяти для пути <audio> без запущенного контекста (soundCopies.js): усиление уже в файле. Элементы создаст ближайший preloadSounds (в касании) */
export const prepareSoundCopies = names => copies.prepare(names.map(n => [n, soundUrl(n)]))
// Копия играет только без запущенного контекста; с ним всё по-прежнему (Web Audio / обычный элемент)
const copyFor = name => (ctx?.state === 'running' ? null : copies.element(name))

// Звуки с громкостью, требующей Web Audio (< 1 на iOS с Audio Session API, > 1
// усиление — см. playSound): заранее декодируем их буферы, чтобы первый звук не ждал
function warmGainBuffers() {
  if (!ctx) return
  for (const name of ALL_SOUNDS) {
    if (needsGain(getSoundVolume(name))) loadGainBuffer(ctx, name, soundUrl(name)).catch(() => {})
  }
}
onSoundVolumeChange(warmGainBuffers)

// Call synchronously in gesture handler — resumes AudioContext.
// iOS gesture unlock is page-wide: after this, HTMLAudioElement.play() from
// setTimeout fires instantly without the ~700ms first-play delay.
export function unlockAudio() {
  if (!ctx || isMicBusy()) return
  pLog(`[sound] unlockAudio — ctx.state=${ctx.state}`)
  // Не только 'suspended': после прерывания iOS держит 'interrupted'
  if (ctx.state !== 'running') {
    logSound('audiocontext', 'resume')
    ctx.resume()
      .then(() => pLog(`[sound] AudioContext running`))
      .catch(e => pLog(`[sound] resume FAILED: ${e.message}`))
  }
}

// Беззвучный режим колоды повторения («Не могу слушать»): пока включён, звуки интерфейса — сообщения чата, «верно»/
// «неверно», закрепление — молчат. Выставляет плеер (useLessonWordAudio.js), при выходе из урока сбрасывается
let muted = false
export function setSoundsMuted(value) { muted = !!value }

// Фильтр «пользователь отключил этот звук» (шестерёнка в шапке урока): fn(name)
// → false = не играть. Регистрирует features/player/lessonPrefs.js — shared/lib
// фичи не импортирует. Без фильтра играет всё
let soundFilter = null
export function setSoundFilter(fn) { soundFilter = typeof fn === 'function' ? fn : null }

// Подписка «звук стартовал»: cb(name, durationSec) после успешного play()
// (durationSec = 0, пока метаданных ещё нет). Для свечения снизу чата
// (player/soundGlow.js): shared/lib фич не импортирует, поэтому публикацию
// уровня делает подписчик. Возвращает функцию отписки
const playedListeners = new Set()
export function onSoundPlayed(cb) {
  playedListeners.add(cb)
  return () => { playedListeners.delete(cb) }
}
// info — { путь: 'webaudio' | 'audio', задержка: мс от запроса до старта }
function notifyPlayed(name, duration, info) {
  if (!playedListeners.size) return
  const d = duration
  playedListeners.forEach(cb => cb(name, d > 0 && Number.isFinite(d) ? d : 0, info))
}
const now = () => (typeof performance !== 'undefined' ? performance.now() : 0)

// Подписка «звук заглушён воротами» (soundGate.js): cb(name, { путь, задержка, причина }) — журнал чата финала
const droppedListeners = new Set()
export function onSoundDropped(cb) {
  droppedListeners.add(cb)
  return () => { droppedListeners.delete(cb) }
}
const notifyDropped = (name, info) => droppedListeners.forEach(cb => cb(name, info))

// where — кто просит звук ('word-choice', 'феед', 'таблица'…). В отчёт
// дебага уходит вместе с итогом: по одному «OK» нельзя было понять, почему
// ученик звука не услышал — промис play() резолвится в момент СТАРТА, а
// дальше элемент мог встать на паузу или оборваться (см. soundTrace.js).
// opts.ignoreFilter — предпрослушивание на ползунке админа: пользовательский
// выключатель («Звук печатанья», «Звук получения XP») не должен делать ползунок немым
export function playSound(name, where = null, opts = null) {
  if (muted) return
  // Окно тишины на время записи голоса (soundQuiet.js): сообщение/XP откладываются, остальное не играет
  if (suppressSound(name, () => playSound(name, where, opts))) { pLog(`[sound] ${name} подавлен: ${silenceReasons().length ? `полная тишина (${silenceReasons().join(', ')})` : 'идёт запись голоса'}`); return }
  if (!opts?.ignoreFilter && soundFilter && !soundFilter(name)) { pLog(`[sound] ${name} отключён в настройках`); return }
  const volume = getSoundVolume(name)
  // Громкость < 1 и есть Audio Session API (iOS 16.4+): <audio>.volume на iPhone
  // игнорируется — играем через Web Audio с GainNode. Громкость > 1 (усиление) —
  // тоже Web Audio: <audio>.volume выше 1.0 не бывает. Громкость 1 (по умолчанию)
  // и всё остальное — прежний путь <audio>
  if (ctx && needsGain(volume)) { playGain(name, where, volume, opts?.gate); return }
  playHtml(name, where, volume, opts?.gate)
}

function playGain(name, where, volume, gate) {
  const rec = traceSoundRequest(name, null, { откуда: where, состояниеCtx: ctx.state, путь: 'webaudio', громкость: volume })
  logSound('audiocontext', name)
  const asked = now(), state = `${gainBufferReady(name) ? 'буфер был готов' : 'буфер не был декодирован'}, ctx ${ctx.state}`
  playWithGain(ctx, name, soundUrl(name), volume, gate)
    .then(duration => {
      const info = { путь: 'webaudio', задержка: Math.round(now() - asked) }
      if (gate?.stale()) { rec.итог = 'отменён: опоздал'; notifyDropped(name, { ...info, причина: state }); return }
      traceSoundStarted(rec); rec.итог = 'прозвучал'
      notifyPlayed(name, duration, info)
      pLog(`[sound] ${name} OK webaudio ×${volume}${where ? ` (${where})` : ''}`)
    })
    .catch(e => {
      traceSoundFailed(rec, e.message)
      pLog(`[sound] ${name} webaudio FAILED: ${e.message} — играем <audio> (громкость не применится)`)
      playHtml(name, where, volume, gate)
    })
}

function playHtml(name, where, volume, gate) {
  if (gate?.stale()) { notifyDropped(name, { путь: 'audio', задержка: null, причина: 'не нужен или опоздал ещё до запуска <audio>' }); return } // отказ Web Audio пришёл поздно
  const copy = copyFor(name)
  let audio = copy ?? htmlCache[name]
  if (!audio) {
    audio = new Audio(soundUrl(name))
    htmlCache[name] = audio
    lateMade.add(name)
  }
  // Вклинились посреди прогрева (warmSound): он больше не ставит на паузу, звук включаем сами
  if (warming.delete(name)) audio.muted = false
  const vol = volume > 1 || (copy && copies.gainOf(name) !== 1) ? 1 : volume   // <audio>.volume — только 0..1 (выше бросает IndexSizeError)
  if (audio.volume !== vol) audio.volume = vol   // Android/десктоп; на iOS игнорируется
  const rec = traceSoundRequest(name, audio, { откуда: where, состояниеCtx: ctx?.state ?? null })
  // Элемент после беззвучного прогрева на iPhone остаётся «пустым» (duration = 0): play() кончается мгновенно и без звука — перезагружаем (журнал чата 2026-12-25)
  if (audio.duration === 0) audio.load?.()
  // Only seek to start if not already there — avoids iOS re-decode stall on fresh objects
  if (audio.currentTime > 0) audio.currentTime = 0
  // Элемент из кэша НЕ выбрасываем ни по отказу play(), ни по «долго не
  // стартует» (раньше: NotAllowedError/AbortError/сторож 1,5 с, v3.2.1855).
  // Новый <audio>, созданный здесь, вне жеста, не лучше жестового из
  // preloadSounds: на медленной сети (play() ещё грузит файл) каждый звук
  // выбрасывал недогруженный элемент, и звуки так и не прогревались — «в
  // других уроках нет звуков». Выбрасывает кэш только прерывание сессии
  // (onCtxStateChange), пересоздаёт — следующий жест
  logElementSound('audio-play', name, audio)
  gate?.element(audio, rec)
  const asked = now(), readyState = audio.readyState
  audio.play()
    .then(() => {
      const info = { путь: 'audio', задержка: Math.round(now() - asked), ...(copy ? { копия: copies.gainOf(name) } : {}) }
      if (gate && !gate.started()) { notifyDropped(name, { ...info, причина: `элемент был готов на ${readyState ?? '?'} из 4` }); return }
      traceSoundStarted(rec); notifyPlayed(name, audio.duration, info); pLog(`[sound] ${name} OK${where ? ` (${where})` : ''}`)
    })
    .catch(e => { traceSoundFailed(rec, e.message); pLog(`[sound] ${name} FAILED: ${e.message}`) })
}

// Прогрев звука БЕЗ слышимого звука: беззвучный play() → pause() → в начало. Зачем: на iOS первый
// play() элемента, который давно доиграл (или ещё не играл), стартует с задержкой 100–700 мс, пока
// декодер заново не прогреется; у остальных повторов элемент «тёплый» — звук первого шарика XP в
// итогах урока «опаздывал» относительно прилёта, остальные шли в такт (XpTransfer.jsx зовёт это при
// показе итогов, за 0,7 с до первого прилёта). muted-автозапуск iOS разрешает без жеста. После прогрева
// элемент стоит на 0 → playSound не делает seek (currentTime > 0 — тот самый повторный декод).
// Не трогает элемент, который сейчас играет; если playSound успел вклиниться посреди прогрева —
// прогрев ничего не останавливает (playSound снимает метку и сам включает звук)
const warming = new Map() // name → промис идущего прогрева: второй ждущий не считает звук готовым раньше срока
export function warmSound(name) {
  const audio = htmlCache[name]
  if (warming.has(name)) return warming.get(name)
  if (!audio || !audio.paused || isMicBusy()) return
  audio.muted = true
  logElementSound('audio-play', `warm:${name}`, audio)
  let done
  const warmed = new Promise(resolve => { done = resolve })
  warming.set(name, warmed)
  const finish = () => {
    if (warming.delete(name)) { audio.pause(); audio.currentTime = 0; if (audio.duration === 0) audio.load?.() } // прогрев не оставляет элемент «пустым»
    audio.muted = false
    done()
  }
  pLog(`[sound] warm ${name}`)
  try { audio.play().then(finish, finish) } catch { finish() }
  return warmed
}

/** Дождаться, когда звук готов прозвучать без задержки. Запущенный AudioContext и звук с усилением — ждём декодированный буфер; иначе элемент <audio>: уже загруженный
 *  (создан в касании) не трогаем, незагруженный греем беззвучно (без касания iPhone не грузит медиа через load(), а muted-play — грузит).
 *  Всегда резолвится (отказ — тоже); срока не ставит — это дело вызывающего. Созданный здесь элемент заменится на ближайшем жесте (lateMade), как в playSound */
export function whenSoundReady(name) {
  if (ctx?.state === 'running' && needsGain(getSoundVolume(name))) return loadGainBuffer(ctx, name, soundUrl(name)).then(() => {}, () => whenElementReady(name))
  return whenElementReady(name)
}

function whenElementReady(name) {
  if (copyFor(name)) return Promise.resolve() // копия в памяти уже загружена в касании
  let audio = htmlCache[name]
  if (!audio) {
    audio = htmlCache[name] = new Audio(soundUrl(name))
    lateMade.add(name)
  }
  if (!warming.has(name) && audio.readyState >= 3 && audio.duration > 0) return Promise.resolve()
  return warmSound(name) ?? Promise.resolve()
}

function evictAll(why) {
  const names = Object.keys(htmlCache)
  if (!names.length) return
  names.forEach(n => delete htmlCache[n])
  lateMade.clear()
  warming.clear()
  copies.dropElements()
  pLog(`[sound] кэш звуков сброшен (${why}): ${names.join(', ')}`)
}
