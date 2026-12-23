import { visemeAt } from './mouthRhythm.js'
import { buildCodeTrack, createCodePicker, codeAtTrack } from './mouthVisemes.js'
import { levelAt } from '../../../shared/lib/audioEnvelope.js'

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
// ENV_HOLD_MS, закрывается рот только после ENV_CLOSE_MS; открывается из тишины сразу — начало звука не опаздывает.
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
  now = () => (globalThis.performance?.now?.() ?? Date.now()), pollMs = 0, v2 = null, lv = null,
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
  let held = 'closed', heldAt = -Infinity // рот по громкости: текущая форма и когда сменилась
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
    const t = audio.currentTime
    if (stalled(t, now())) apply(picker ? 'X' : 'closed')
    else if (picker) {
      const r = picker.pick(t)
      apply(r.code)
      if (r.word >= 0 && r.word !== lastWord) { lastWord = r.word; v2.onWord?.(r.word) }
    } else if (lvNow()) {
      const s = envNext(held, levelAt(lvNow(), t)), wall = now()
      if (s !== held && wall - heldAt >= (held === 'closed' ? 0 : s === 'closed' ? ENV_CLOSE_MS : ENV_HOLD_MS)) { held = s; heldAt = wall }
      apply((held !== 'closed' && roundAt(t)) || held)
    } else {
      // Подсказка индекса слова — только вперёд; seek назад сбрасывает её
      const shape = visemeAt(current, t, hint)
      apply(shape)
      if (current?.length) hint = Math.max(0, indexHint(current, t, hint))
    }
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
      hint = 0; lastT = -1; lastMove = now(); lastWord = -1; held = 'closed'; heldAt = -Infinity
      picker?.reset()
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
