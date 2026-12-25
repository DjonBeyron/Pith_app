import { wordSegments, wordShapes } from '../../../shared/lib/visemeLetters.js'
import { levelAt } from '../../../shared/lib/audioEnvelope.js'
import { buildCodeTrack, segIndexAt, LESS_OPEN, MIN_HOLD } from './mouthVisemes.js'
import { mouthLevelAt } from './mouthClock.js'

// «Живой» рот по громкости файла (владелец 2026-12-25, кружок Пита: «рот в некоторых звуках не меняется»). Раньше громкость давала только три формы (закрыт / приоткрыт / открыт),
// буквы — лишь округление на «о / у»: на ровной по громкости речи рот стоял в одной форме по 300–700 мс, губы на «п / б / м» не смыкались. Теперь:
//  · КОГДА рот открыт — по-прежнему решает громкость файла (пороги с запасом и выдержки ниже; закрытие в паузах и упреждение не менялись);
//  · КАКАЯ форма — по буквам слова (дорожка mouthVisemes.buildCodeTrack: все девять форм X A–H, какие есть у Пита и Мии; буквы раскладываются по времени слова, гласные длиннее согласных;
//    английские слова — по сочетаниям букв, visemeEnglish.js): «о / ё» округляют, «у / ю / w» — трубочка, «и / ы / е / э» — зубы и полуоткрытый, «ф / в» — зуб на губе, «л» — язык;
//  · губные «п / б / м» смыкают рот на LIP_MS, даже когда буква короче выдержки формы и в дорожке её съел сосед (lipSlots) — кроме случая, когда звук в этот миг на местном
//    максимуме громкости (тайминг слова промахнулся мимо смычки: на громкой гласной губы не смыкаем);
//  · степень открытия — по громкости ОТНОСИТЕЛЬНО местного максимума (скользящее окно ± LOCAL_S): тихая фраза после громкой не сидит вся в «приоткрыт», провал между слогами прикрывает рот
//    («а» широко → полуоткрыт, «е» → зубы; округлые «о / у» остаются округлыми). Закрытие — по абсолютной громкости, как раньше: в паузе рот закрыт;
//    на громком звуке гласные «и / ы» (форма «зубы рядом») приоткрываются до полуоткрытого, согласные остаются «зубами»: слова из одних «и» и согласных («жизни») тоже двигаются;
//  · между словами по таймингам, пока звук идёт, — общая форма (D, а после «а» — C: не сливается с соседней), а не замирание;
//  · форма не мелькает: смена не чаще MIN_HOLD (70 мс); губам можно прервать форму через LIP_IN_MS и уступить следующей через LIP_OUT_MS.
// Чистая логика без DOM (тесты — mouthEnvPick.test.js). Возвращает 'closed' или код формы.

export const ENV_HALF_AT = 0.12, ENV_OPEN_AT = 0.45, ENV_CLOSE_AT = 0.07, ENV_UNOPEN_AT = 0.33, ENV_HOLD_MS = 110, ENV_CLOSE_MS = 70
export const LOCAL_S = 0.5, LOCAL_FLOOR = 0.3, REL_K = 0.75 // относительная громкость × REL_K идёт в те же пороги: ≥ 60 % местного максимума — «широко», < 44 % — «приоткрыт»
// Прикрытая версия формы для средней громкости: как LESS_OPEN (mouthVisemes.js), но округлые «о» и «у» остаются округлыми — их узнают по форме губ, а не по ширине
const SOFT = { ...LESS_OPEN, E: 'E', F: 'F' }
const VOWEL_W = 0.75 // вес формы-гласной (как в visemeLetters.js)
export const DIP_S = 0.06 // провал громкости короче — не пауза
export const LIP_MS = 60, LIP_IN_MS = 50, LIP_OUT_MS = 50, LIP_LOUD = 0.85
export const envShape = level => (level >= ENV_OPEN_AT ? 'open' : level >= ENV_HALF_AT ? 'half' : 'closed')
/** Следующая степень от текущей: закрыться — только ниже ENV_CLOSE_AT, из «открыт» в «приоткрыт» — ниже ENV_UNOPEN_AT (у порога форма не мечется) */
export function envNext(held, level) {
  if (held === 'closed') return envShape(level)
  if (level < ENV_CLOSE_AT) return 'closed'
  if (held === 'half') return level >= ENV_OPEN_AT ? 'open' : 'half'
  return level < ENV_UNOPEN_AT ? 'half' : 'open'
}

/** Моменты смыкания губ [{ at, end }] (с): каждая «п / б / м» слова — отрезок не короче LIP_MS вокруг своей середины, в пределах слова */
export function lipSlots(timings, lipMs = LIP_MS) {
  const out = []
  for (const w of Array.isArray(timings) ? timings : []) {
    if (!w || !Number.isFinite(w.start) || !Number.isFinite(w.end) || w.end <= w.start) continue
    for (const s of wordSegments(String(w.word ?? ''), w.start, w.end)) {
      if (s.code !== 'A') continue
      const half = Math.max(s.end - s.at, lipMs / 1000) / 2, mid = (s.at + s.end) / 2
      out.push({ at: Math.max(w.start, mid - half), end: Math.min(w.end, mid + half) })
    }
  }
  return out
}
/** Гласные «зубы рядом» (и, ы, ee): отрезки [{ at, end }] (с) — на громком звуке рот на них приоткрывается, на согласных с той же формой — нет */
export function brightSlots(timings) {
  const out = []
  for (const w of Array.isArray(timings) ? timings : []) {
    if (!w || !Number.isFinite(w.start) || !Number.isFinite(w.end) || w.end <= w.start) continue
    const shapes = wordShapes(String(w.word ?? '')), total = shapes.reduce((a, x) => a + x.w, 0)
    let at = w.start
    for (const x of shapes) { const end = at + (w.end - w.start) * x.w / total; if (x.code === 'B' && x.w >= VOWEL_W) out.push({ at, end }); at = end }
  }
  return out
}
/** Дорожка рта по таймингам слов: формы по буквам + смыкания губ + гласные «и / ы». Общая для сцен (рот по громкости) и репетиции (lessonVoice.js) */
export const buildMouthTrack = timings => ({ track: buildCodeTrack(timings), lips: lipSlots(timings), bright: brightSlots(timings) })
const inSlot = (slots, t) => { for (const s of slots) { if (t < s.at) return false; if (t < s.end) return true } return false }
/** Код формы по буквам в момент t (с): 'A' на смыкании губ, иначе по дорожке; пауза между словами — 'X' */
export function codeAtMouth(m, t) {
  if (!m || !Number.isFinite(t)) return 'X'
  if (inSlot(m.lips, t)) return 'A'
  const i = segIndexAt(m.track, t)
  return i < 0 ? 'X' : m.track[i].code
}

const localMax = new WeakMap() // огибающая → Float32Array местных максимумов (скользящее окно ± LOCAL_S), считается один раз
function localOf(lv) {
  let m = localMax.get(lv)
  if (!m) {
    const a = lv.levels, r = Math.max(1, Math.round(LOCAL_S * lv.hz))
    m = new Float32Array(a.length)
    for (let i = 0; i < a.length; i++) { let x = 0; for (let j = Math.max(0, i - r), to = Math.min(a.length - 1, i + r); j <= to; j++) if (a[j] > x) x = a[j]; m[i] = x }
    localMax.set(lv, m)
  }
  return m
}
/** Громкость в момент t относительно местного максимума, 0…1 (тихий участок усиливается не больше чем в 1 / LOCAL_FLOOR раз) */
export function relLevelAt(lv, t) {
  const a = lv?.levels
  if (!a?.length || !Number.isFinite(t)) return 0
  const i = Math.max(0, Math.min(a.length - 1, Math.floor(t * lv.hz)))
  return Math.min(1, levelAt(lv, t) / Math.max(LOCAL_FLOOR, localOf(lv)[i]))
}

export function createEnvPicker() {
  let held = 'closed', heldAt = -Infinity, openAt = -Infinity // степень открытия по громкости, когда сменилась и когда рот открылся из закрытого
  let code = 'closed', codeAt = -Infinity
  let mouth = null, mouthOf = null, gap = null // gap — форма между словами (звук идёт, букв нет): выбирается при входе в промежуток, отличная от только что показанной
  return {
    reset() { held = 'closed'; heldAt = openAt = codeAt = -Infinity; code = 'closed'; gap = null },
    /** Огибающая появилась посреди реплики: рот продолжает с открытости, что была по таймингам слов */
    seed(shape, wall) { if (shape !== 'closed' && held === 'closed') { held = shape; heldAt = openAt = wall } },
    /** lv — огибающая, timings — слова реплики, at — время файла сейчас (с), lead — упреждение (с), wall — performance.now() (мс) → 'closed' | код формы */
    pick(lv, timings, at, lead, wall) {
      const abs = mouthLevelAt(sec => levelAt(lv, sec), at, lead) // открыться — по громкости «через упреждение», закрыться — «через половину»
      const t = at + lead, rel = relLevelAt(lv, t)
      let s = envNext(held, abs < ENV_HALF_AT ? abs : Math.max(ENV_HALF_AT, rel * REL_K))
      // короткий провал громкости (смычка «т / к / п» внутри слова: через DIP_S звук уже снова идёт) рот не захлопывает на кадр — он прикрывается, а смыкание губ рисуют буквы
      if (s === 'closed' && held !== 'closed' && Math.max(levelAt(lv, t + DIP_S / 2), levelAt(lv, t + DIP_S)) >= ENV_HALF_AT) s = 'half'
      // из закрытого — сразу; «приоткрыт → широко» сразу после открытия (резкое начало звука) — тоже сразу; закрыться — не раньше ENV_CLOSE_MS после открытия; прочие смены — через ENV_HOLD_MS
      const free = held === 'closed' || (s === 'open' && heldAt === openAt)
      if (s !== held && (free || wall - (s === 'closed' ? openAt + ENV_CLOSE_MS : heldAt + ENV_HOLD_MS) >= 0)) { if (held === 'closed') openAt = wall; held = s; heldAt = wall }
      if (held === 'closed') { code = 'closed'; codeAt = wall; return code }
      if (mouthOf !== timings) { mouthOf = timings; mouth = buildMouthTrack(timings) }
      let want = codeAtMouth(mouth, t)
      if (want === 'A' && rel >= LIP_LOUD) want = 'B' // громкая гласная — тайминг промахнулся мимо смычки
      if (want === 'X') { gap ??= code === 'D' ? 'C' : 'D'; want = held === 'half' ? SOFT[gap] : gap } else gap = null
      if (gap) { /* форма промежутка готова */ } else if (held === 'half') want = SOFT[want] ?? want
      else if (want === 'B' && inSlot(mouth.bright, t)) want = 'C' // громкая «и / ы»: рот приоткрывается, согласные с той же формой остаются «зубами» — «жизни» не стоит в одной форме
      if (want !== code) {
        // сразу — из закрытого и когда рот только что открылся, а громкость тут же дала «широко» (резкое начало звука); губам — своя короткая выдержка
        const need = code === 'closed' || (codeAt === openAt && heldAt > openAt && code !== 'A') ? 0 : want === 'A' ? LIP_IN_MS : code === 'A' ? LIP_OUT_MS : MIN_HOLD * 1000
        if (wall - codeAt >= need) { code = want; codeAt = wall }
      }
      return code
    },
  }
}
