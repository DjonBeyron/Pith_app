import { visemeAt } from './mouthRhythm.js'
import { buildCodeTrack, createCodePicker } from './mouthVisemes.js'
import { createEnvPicker, ENV_HALF_AT } from './mouthEnvPick.js'
import { createMouthClock, mouthLeadSec, rateOf } from './mouthClock.js'
import { createMouthDiag } from './mouthDiag.js'
import { sceneTrace, sceneTraceEnabled } from './sceneTrace.js'
import { voiceEnvReadyAt } from '../../../shared/lib/voiceEnv.js'

// Рот в такт файлу озвучки: опрос audio.currentTime → визема (mouthRhythm.js)
// → apply(shape) (в useSceneDirectorV2 это setMouth на DOM-группе кота — без
// React). Опрос идёт ТОЛЬКО пока создатель зовёт start()…stop() (реплика
// звучит): rAF на обычных устройствах; на слабых (pollMs > 0) — редкий
// setTimeout ~35 мс вместо каждого кадра; при скрытой вкладке — редкий
// опрос раз в 250 мс (rAF там не тикает, а рот надо закрыть).
// Устойчивость к рассинхрону: пауза/seek/буферизация (readyState < 2 или
// currentTime не растёт дольше STALL_MS) → рот закрыт; как только время пошло
// — визема снова по currentTime, без накопленного дрейфа.
// «Живой Пит v2» (опция v2 = { lv, onWord } | null; флаг animV2, animFlags.js): вместо closed/half/open в apply приходит КОД Rhubarb
// (X A–H) по буквам слов (дорожка, mouthVisemes.js) с гейтом по огибающей громкости lv (envelopeLevels; нет — только буквы);
// onWord(i) — граница слова (зрачки: pupilLook.js). Без v2 — прежнее поведение.
// Рот по громкости самого файла (опция lv = { hz, levels } | null, без v2; владелец 2026-12-08, Мия в кафе: «рот неверно подстраивается под звуки»): форма берётся
// из огибающей звука в момент currentTime (тихо — закрыт, средне — приоткрыт, громко — открыт), а не из таймингов слов: они бывают сдвинуты или приблизительны.
// Чтобы рот не дёргался на каждом провале громкости внутри слова (v3.3.479): пороги с запасом (гистерезис, envNext), между «открыт» и «приоткрыт» форма держится
// ENV_HOLD_MS; открывается из тишины сразу, и сразу же после открытия может стать «широко» (резкое начало звука); закрывается — как только стало тихо, но не раньше
// ENV_CLOSE_MS после ОТКРЫТИЯ (короткая вспышка не мигает). Раньше выдержка закрытия считалась от любой последней смены формы, и на резком конце звука шаг
// «открыт → приоткрыт» заново взводил её: рот закрывался на 70–110 мс позже звука, а на резком начале «широко» наступало только через 110 мс после «приоткрыт»
// (замер на стенде _stand/final/mouth.html, владелец 2026-12-25: «слегка не синхронно»).
// Часы и упреждение (mouthClock.js): время файла между обновлениями currentTime досчитывается по performance.now() (ступенчатые часы iPhone), рот рисуется на lead раньше
// звука (lead — опция, секунды файла; по умолчанию mouthLeadSec: кадр до экрана + фаза опроса), закрывается с половиной упреждения. Итог реплики — строка «рот: …» в трассе (mouthDiag.js).
// Какая форма у открытого рта (владелец 2026-12-23: «рта буквы О нет»; 2026-12-25: «рот в некоторых звуках не меняется») — по буквам слов, все девять форм, губы смыкаются на «п / б / м»,
// степень открытия — по громкости относительно местного максимума: mouthEnvPick.js (там же пороги и выдержки ENV_*). В apply уходит 'closed' или код формы.
// Таймеры/rAF/часы инъектируются для тестов.

export const STALL_MS = 260
export const HIDDEN_POLL_MS = 250
export const WEAK_POLL_MS = 35
export { ENV_HALF_AT, ENV_OPEN_AT, ENV_CLOSE_AT, ENV_UNOPEN_AT, ENV_HOLD_MS, ENV_CLOSE_MS, envShape, envNext } from './mouthEnvPick.js'

export function createMouthSync(audio, timings, apply, {
  raf = globalThis.requestAnimationFrame, caf = globalThis.cancelAnimationFrame, timers = globalThis,
  now = () => (globalThis.performance?.now?.() ?? Date.now()), pollMs = 0, v2 = null, lv = null, lead = null,
  isHidden = () => (typeof document !== 'undefined' && document.hidden),
} = {}) {
  let active = false
  let frame = 0
  let timer = null
  let hint = 0
  let lastT = -1
  let lastMove = 0
  let current = timings
  const mkPicker = t => createCodePicker(buildCodeTrack(t), v2.lv ?? null, undefined, v2.edgeHold)
  let picker = v2 ? mkPicker(timings) : null
  let lastWord = -1
  const lvNow = () => (typeof lv === 'function' ? lv() : lv) // огибающая может появиться уже во время реплики (считается при прогреве)
  const envPick = createEnvPicker() // рот по громкости: когда открыт — громкость, какая форма — буквы (mouthEnvPick.js)
  const clock = createMouthClock()
  let diag = null, leadS = 0
  // Огибающая подхвачена посреди реплики (досчиталась после старта): рот продолжает с той формы, что была по таймингам слов, — без лишнего закрытия на такт
  let began = null, picked = null, lastShape = 'closed' // began — время стены первого старта; picked — { wall, at } первого такта по огибающей

  // Стоит ли звук (пауза / перемотка / нет данных / время не идёт)
  function stalled(t, wall) {
    if (audio.paused || audio.seeking || (audio.readyState != null && audio.readyState < 2)) return true
    if (t !== lastT) { lastT = t; lastMove = wall; return false }
    return wall - lastMove > STALL_MS
  }

  function tick() {
    if (!active) return
    const raw = audio.currentTime, wall = now()
    if (stalled(raw, wall)) { clock.reset(); apply(picker ? 'X' : 'closed'); schedule(); return }
    const at = clock.read(raw, wall, rateOf(audio)), t = at + leadS // at — время файла сейчас, t — с упреждением
    let open, code
    if (picker) {
      const r = picker.pick(t)
      apply(r.code); open = r.code !== 'X'; code = r.code
      if (r.word >= 0 && r.word !== lastWord) { lastWord = r.word; v2.onWord?.(r.word) }
    } else if (lvNow()) {
      if (!picked) { picked = { wall, at }; envPick.seed(lastShape, wall) }
      code = envPick.pick(lvNow(), current, at, leadS, wall)
      apply(code); open = code !== 'closed'
    } else {
      // Подсказка индекса слова — только вперёд; seek назад сбрасывает её
      const shape = visemeAt(current, t, hint)
      apply(shape); open = shape !== 'closed'; lastShape = code = shape
      if (current?.length) hint = Math.max(0, indexHint(current, t, hint))
    }
    diag?.sample(wall, raw, at, open, code)
    schedule()
  }

  function schedule() {
    const hidden = isHidden()
    if (hidden || pollMs > 0) timer = timers.setTimeout(tick, hidden ? HIDDEN_POLL_MS : pollMs)
    else frame = raf(tick)
  }

  function clear() {
    if (frame) { caf(frame); frame = 0 }
    if (timer) { timers.clearTimeout(timer); timer = null }
  }

  return {
    start() {
      if (active) return
      active = true
      hint = 0; lastT = -1; lastMove = now(); lastWord = -1; envPick.reset()
      picker?.reset(); clock.reset(); began ??= now()
      leadS = lead ?? mouthLeadSec({ pollMs, rate: rateOf(audio), audio })
      if (!diag && sceneTraceEnabled()) diag = createMouthDiag() // одна сводка на реплику: пауза и продолжение её не обнуляют
      tick()
    },
    // Тайминги могут уточниться после старта (loadedmetadata → длительность файла)
    setTimings(t) {
      current = t; hint = 0
      if (v2) picker = mkPicker(t)
    },
    stop() {
      if (!active) return
      active = false
      clear()
      apply('closed')
      if (diag) { // реплика кончилась или оборвана — строка «рот: …» в трассу
        const env = v2 ? null : lvNow(), ready = voiceEnvReadyAt(env)
        const envNote = !env || !picked ? null : picked.wall - began < 50 ? `огибающая готова ${ready != null && ready <= began ? `за ${Math.round(began - ready)} мс до старта` : 'к старту'}` : `огибающая подхвачена на ${Math.round(picked.at * 1000)} мс реплики`
        const line = diag.report({ audio, lv: env, gateAt: ENV_HALF_AT, leadSec: leadS, pollMs, envNote, envFrom: picked?.at ?? 0, wordAt: sec => current?.find?.(w => sec < w.end)?.word ?? null })
        diag = null
        if (line) sceneTrace(line)
      }
    },
    isActive: () => active,
  }
}

// Индекс последнего слова, начавшегося не позже t (чтобы следующий опрос не
// шёл с нуля); при t раньше подсказки — 0
function indexHint(timings, t, from) {
  if (timings[from] && timings[from].start > t) return 0
  let i = from
  while (i + 1 < timings.length && timings[i + 1].start <= t) i++
  return i
}
