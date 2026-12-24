// Голос Пита в уроке: одна реплика за раз через общий <audio> сцен (в сцене финала — буфер игры, dialogSound.prepare). say(text, { rate, onTime }) → промис: true — договорил, false — оборвали (stop).
// onTime(мс звука, длительность мс) — часы печати фразы и заливки пилюли; onMouth(уровень 0…1 | null — конец, код формы рта по букве 'A'…'H' | null) — рот Пита по огибающей громкости файла (voiceEnv.js);
// огибающая ещё не посчитана — по таймингам слов озвучки (рот открыт только внутри слова), нет и их — ровное «бормотание».
// Нет озвучки реплики — тишина на время чтения (часы идут так же: текст печатается, урок не встаёт). Зависания нет: реплика кончается не позже своей длительности + запас.
import { getSceneAudioElement } from '../../scene/v2/sceneAudioUnlock.js'
import { voiceEnvOf } from '../../../shared/lib/voiceEnv.js'
import { buildCodeTrack, codeAtTrack } from '../../scene/v2/mouthVisemes.js'
import { dialogSound } from '../ui/dialogSound.js'
import { lessonKey } from './lessonScript.js'
import { forMouth } from './lessonSayAs.js'

export const TICK_MS = 40
export const LOAD_MS = 4000 // сколько ждём начала звука (файл грузится по сети), прежде чем считать срок реплики
export const TIGHT_MS = 60 // запас после последнего слова подводки
export const TAIL_MS = 1500 // запас к длительности файла: «ended» не пришёл — идём дальше
const murmur = ms => 0.35 + 0.35 * Math.abs(Math.sin(ms / 90))
/** Рот по таймингам слов [{ start, end }] (с): внутри слова — открыт и «жуёт», между словами — закрыт */
export const wordLevel = (words, sec) => (words.some(w => sec >= w.start && sec < (w.end ?? w.start + 0.25)) ? murmur(sec * 1000) : 0)
export const readMs = text => Math.min(6000, Math.max(900, String(text ?? '').length * 65))

export function createLessonVoice({ voice = {}, srcOf = null, onMouth = () => {}, onWay = null, getEl = getSceneAudioElement, sound = dialogSound, envOf = voiceEnvOf, now = () => performance.now(), setTick = setInterval, clearTick = clearInterval } = {}) {
  let cur = null // { finish }
  const hitOf = text => { const h = voice?.[lessonKey(text)]; return h?.url ? h : null }
  function stop() { cur?.finish(false) }
  async function say(text, { rate = 1, onTime = null, tight = false } = {}) { // tight — реплика-подводка («попробуй сказать»): кончается сразу после последнего слова, без хвоста тишины файла (владелец 2026-12-19: «сократить паузу»)
    stop()
    const hit = hitOf(text)
    const src = hit ? srcOf?.(hit.url) ?? hit.url : null
    let done = null, el = null, timer = 0, onEnd = null
    const me = {}
    const promise = new Promise(r => { done = r })
    me.finish = ok => {
      if (cur !== me) return
      cur = null
      clearTick(timer)
      if (el) { try { el.removeEventListener('ended', onEnd); el.removeEventListener('error', onEnd); if (!ok || el.ended === false) el.pause(); el.playbackRate = 1 } catch { /* элемент уже убран */ } }
      onMouth(null)
      done(ok)
    }
    cur = me
    try { await sound.ready?.() } catch { /* звук без паузы */ } // страница возвращалась из фона: ждём касания «Продолжить» — оно перезапускает звук игры (dialogSound.ready)
    if (cur !== me) return promise
    if (src) { try { await sound.wait(src, rate) } catch { /* без буфера — запасной путь */ } }
    if (cur !== me) return promise
    const total = hit?.duration > 0 ? hit.duration * 1000 : readMs(text)
    const t0 = now()
    let clock = () => (now() - t0) * rate // нет файла: часы чтения
    if (src) {
      try {
        const way = sound.prepare(src, rate)
        onWay?.(way, src)
        el = getEl()
        el.pause(); el.src = src; el.currentTime = 0; el.playbackRate = rate
        el.holdThrough = !!tight // подводка: окно речи микрофона держится до следующей фразы — та стартует без задержки на перестройку тракта (dialogBufferAudio.js)
        onEnd = () => me.finish(true)
        el.addEventListener('ended', onEnd); el.addEventListener('error', onEnd)
        el.play()?.catch?.(() => me.finish(true))
        clock = () => (el.currentTime || 0) * 1000
      } catch { el = null }
    }
    let env = null, began = el ? null : t0 // когда звук реально пошёл: файл по сети грузится — рот закрыт, срок реплики считается от начала звука (журнал владельца 2026-12-18: «рот открыт, завис, потом два голоса сразу»)
    const words = (hit?.mouth?.length ? hit.mouth : hit?.words) ?? []
    const lastEnd = tight && hit?.words?.length ? Math.max(...hit.words.map(w => w.end ?? 0)) * 1000 : 0
    // Форма рта — по буквам слова, все девять форм (владелец 2026-12-23: в «если» рот на «с», «л», «и» стоял как на «е»; до того по буквам шли только «о / у»): открыт ли рот — решает громкость
    // (кот показывает код только при уровне от HALF_AT, wordLaneCatVoice.mouth), а «с» — зубы, «л» — язык, «м / б / п» — губы. Между словами кода нет — рот по громкости.
    const track = words.length && words[0]?.word != null ? buildCodeTrack(forMouth(words)) : null
    const formAt = sec => { const c = track ? codeAtTrack(track, sec) : null; return c && c !== 'X' ? c : null }
    timer = setTick(() => {
      const ms = clock()
      if (began == null && (ms > 0 || now() - t0 > LOAD_MS)) began = now()
      onTime?.(ms, total)
      env ??= src ? envOf(src) ?? envOf(hit.url) : null // огибающая считается при прогреве и может досчитаться уже во время реплики: ищем на каждом такте, пока не нашлась
      onMouth(began == null ? 0 : env ? env.levels[Math.min(env.levels.length - 1, Math.floor((ms / 1000) * env.hz))] ?? 0 : words.length ? wordLevel(words, ms / 1000) : murmur(ms), began == null ? null : formAt(ms / 1000))
      if (lastEnd > 0 && ms >= lastEnd + TIGHT_MS) { me.finish(true); return }
      if (began != null && (now() - began) * rate > total + (src ? TAIL_MS : 0)) me.finish(true)
    }, TICK_MS)
    return promise
  }
  return { say, stop, hitOf, speaking: () => !!cur }
}
