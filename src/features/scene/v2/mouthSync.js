import { visemeAt } from './mouthRhythm.js'
import { buildCodeTrack, createCodePicker, codeAtTrack } from './mouthVisemes.js'
import { levelAt } from '../../../shared/lib/audioEnvelope.js'
import { createMouthClock, mouthLeadSec, mouthLevelAt, rateOf } from './mouthClock.js'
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
// Округлый рот (владелец 2026-12-23: «будто рта буквы О нет»): громкость не отличает «о» от «а», поэтому КОГДА рот открыт — решает громкость, а ФОРМУ на «о / у / w» даёт дорожка букв
// (mouthVisemes.buildCodeTrack по таймингам слов): пока рот по громкости открыт и по буквам сейчас E (округлён) или F (трубочка) — в apply уходит этот код; иначе прежние три формы.
// Таймеры/rAF/часы инъектируются для тестов.

export const STALL_MS = 260
export const HIDDEN_POLL_MS = 250
export const WEAK_POLL_MS = 35
export const ENV_HALF_AT = 0.12, ENV_OPEN_AT = 0.45, ENV_CLOSE_AT = 0.07, ENV_UNOPEN_AT = 0.33, ENV_HOLD_MS = 110, ENV_CLOSE_MS = 70
export const envShape = level => (level >= ENV_OPEN_AT ? 'open' : level >= ENV_HALF_AT ? 'half' : 'closed')
/** Следующая форма от текущей: закрыться — только ниже ENV_CLOSE_AT, из «открыт» в «приоткрыт» — ниже ENV_UNOPEN_AT (у порога форма не мечется) */
export function envNext(held, level) {
  if (held === 'closed') return envShape(level)
  if (level < ENV_CLOSE_AT) return 'closed'
  if (held === 'half') return level >= ENV_OPEN_AT ? 'open' : 'half'
  return level < ENV_UNOPEN_AT ? 'half' : 'open'
}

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
  let held = 'closed', heldAt = -Infinity, openAt = -Infinity // рот по громкости: текущая форма, когда сменилась и когда рот открылся из закрытого
  const clock = createMouthClock()
  let diag = null, leadS = 0
  // Огибающая подхвачена посреди реплики (досчиталась после старта): рот продолжает с той формы, что была по таймингам слов, — без лишнего закрытия на такт
  let began = null, picked = null, lastShape = 'closed' // began — время стены первого старта; picked — { wall, at } первого такта по огибающей
  let round = null // дорожка букв для округлых форм (строится при первой надобности, сбрасывается с новыми таймингами)
  const roundAt = t => { round ??= buildCodeTrack(current); const c = codeAtTrack(round, t); return c === 'E' || c === 'F' ? c : null }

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
    let open
    if (picker) {
      const r = picker.pick(t)
      apply(r.code); open = r.code !== 'X'
      if (r.word >= 0 && r.word !== lastWord) { lastWord = r.word; v2.onWord?.(r.word) }
    } else if (lvNow()) {
      if (!picked) { picked = { wall, at }; if (lastShape !== 'closed') { held = lastShape; heldAt = wall; openAt = wall } }
      const s = envNext(held, mouthLevelAt(sec => levelAt(lvNow(), sec), at, leadS)) // открыться — по громкости «через упреждение», закрыться — «через половину»
      // из закрытого — сразу; «приоткрыт → широко» сразу после открытия (резкое начало звука) — тоже сразу; закрыться — не раньше ENV_CLOSE_MS после открытия; прочие смены — через ENV_HOLD_MS
      const free = held === 'closed' || (s === 'open' && heldAt === openAt)
      if (s !== held && (free || wall - (s === 'closed' ? openAt + ENV_CLOSE_MS : heldAt + ENV_HOLD_MS) >= 0)) { if (held === 'closed') openAt = wall; held = s; heldAt = wall }
      apply((held !== 'closed' && roundAt(t)) || held); open = held !== 'closed'
    } else {
      // Подсказка индекса слова — только вперёд; seek назад сбрасывает её
      const shape = visemeAt(current, t, hint)
      apply(shape); open = shape !== 'closed'; lastShape = shape
      if (current?.length) hint = Math.max(0, indexHint(current, t, hint))
    }
    diag?.sample(wall, raw, at, open)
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
      hint = 0; lastT = -1; lastMove = now(); lastWord = -1; held = 'closed'; heldAt = -Infinity; openAt = -Infinity
      picker?.reset(); clock.reset(); began ??= now()
      leadS = lead ?? mouthLeadSec({ pollMs, rate: rateOf(audio), audio })
      if (!diag && sceneTraceEnabled()) diag = createMouthDiag() // одна сводка на реплику: пауза и продолжение её не обнуляют
      tick()
    },
    // Тайминги могут уточниться после старта (loadedmetadata → длительность файла)
    setTimings(t) {
      current = t; hint = 0; round = null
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
        const line = diag.report({ audio, lv: env, gateAt: ENV_HALF_AT, leadSec: leadS, pollMs, envNote, envFrom: picked?.at ?? 0 })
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
