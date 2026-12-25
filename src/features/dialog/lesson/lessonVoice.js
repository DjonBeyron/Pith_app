// Голос Пита в уроке: одна реплика за раз через общий <audio> сцен (в сцене финала — буфер игры, dialogSound.prepare). say(text, { rate, onTime }) → промис: true — договорил, false — оборвали (stop).
// onTime(мс звука, длительность мс) — часы печати фразы и заливки пилюли; onMouth(уровень 0…1 | null — конец, код формы рта по букве 'A'…'H' | null) — рот Пита по огибающей громкости файла (voiceEnv.js);
// огибающая ещё не посчитана — по таймингам слов озвучки (рот открыт только внутри слова), нет и их — ровное «бормотание».
// Время рта — сглаженные часы с упреждением (scene/v2/mouthClock.js): между обновлениями часов элемента время досчитывается по performance.now(), рот открывается на
// упреждение раньше звука (такт TICK_MS + кадр до экрана иначе давали опоздание до 50 мс — стенд _stand/final/mouth.html), закрывается с половиной упреждения. Печать фразы (onTime) идёт по часам как есть.
// Итог реплики — строка «рот: …» (mouthDiag.js) в onDiag (журнал репетиции) — по ней виден настоящий сдвиг на телефоне.
// Нет озвучки реплики — тишина на время чтения (часы идут так же: текст печатается, урок не встаёт). Зависания нет: реплика кончается не позже своей длительности + запас.
import { getSceneAudioElement } from '../../scene/v2/sceneAudioUnlock.js'
import { voiceEnvOf } from '../../../shared/lib/voiceEnv.js'
import { buildMouthTrack, codeAtMouth } from '../../scene/v2/mouthEnvPick.js'
import { createMouthClock, mouthLeadSec, mouthLevelAt } from '../../scene/v2/mouthClock.js'
import { createMouthDiag } from '../../scene/v2/mouthDiag.js'
import { HALF_AT } from '../../../shared/lib/mouthLevels.js'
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

export function createLessonVoice({ voice = {}, srcOf = null, onMouth = () => {}, onWay = null, onDiag = null, getEl = getSceneAudioElement, sound = dialogSound, envOf = voiceEnvOf, now = () => performance.now(), setTick = setInterval, clearTick = clearInterval } = {}) {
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
      if (me.diag) { try { const line = me.diag(); if (line) onDiag(line) } catch { /* диагностика не мешает уроку */ } }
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
    const track = words.length && words[0]?.word != null ? buildMouthTrack(forMouth(words)) : null // та же дорожка букв, что у рта сцен: формы по буквам + смыкание губ на «п / б / м» (mouthEnvPick.js)
    const formAt = sec => { const c = track ? codeAtMouth(track, sec) : null; return c && c !== 'X' ? c : null }
    const mclock = createMouthClock(), lead = mouthLeadSec({ pollMs: TICK_MS, rate, audio: el }), diag = el && onDiag ? createMouthDiag() : null
    const levelOf = sec => (env ? env.levels[Math.min(env.levels.length - 1, Math.max(0, Math.floor(sec * env.hz)))] ?? 0 : words.length ? wordLevel(words, sec) : murmur(sec * 1000))
    if (diag) me.diag = () => diag.report({ audio: el, lv: env, gateAt: HALF_AT, leadSec: lead, pollMs: TICK_MS })
    timer = setTick(() => {
      const ms = clock(), wall = now()
      if (began == null && (ms > 0 || wall - t0 > LOAD_MS)) began = wall
      onTime?.(ms, total)
      env ??= src ? envOf(src) ?? envOf(hit.url) : null // огибающая считается при прогреве и может досчитаться уже во время реплики: ищем на каждом такте, пока не нашлась
      const at = el ? mclock.read(ms / 1000, wall, rate) : ms / 1000, ahead = at + lead // at — время файла сейчас (досчитанное между обновлениями часов), ahead — с упреждением рта
      const lv = began == null ? 0 : mouthLevelAt(levelOf, at, lead) // открыться — по громкости «через упреждение», закрыться — «через половину»
      const form = began == null ? null : formAt(ahead)
      onMouth(lv, form)
      diag?.sample(wall, ms / 1000, at, lv >= HALF_AT, lv >= HALF_AT ? form ?? 'open' : 'closed')
      if (lastEnd > 0 && ms >= lastEnd + TIGHT_MS) { me.finish(true); return }
      if (began != null && (now() - began) * rate > total + (src ? TAIL_MS : 0)) me.finish(true)
    }, TICK_MS)
    return promise
  }
  return { say, stop, hitOf, speaking: () => !!cur }
}
