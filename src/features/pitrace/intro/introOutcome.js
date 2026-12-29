// Итог игры-знакомства → то, что нужно следующим этапам (решения владельца 2026-12-28). Чистая функция от счёта игры (raceSim.reportRace) и лесенки (introLadder.js).
//  • signal — наблюдения для модели уровня (introResult.introSignal → levelModel.applySignal, тип 'intro'): проход A (перевод → слово) — ось словаря, проход B (слово на слух → перевод) — ось слуха;
//    вес ответа тапом меньше голоса, поэтому режим считается по проходам отдельно (проход B идёт тапом и в голосовой игре, если русская модель слуха не скачана);
//  • metrics — introResult.introMetrics (сколько слов, исходы, среднее время, потолок CEFR по каждому проходу, режим);
//  • xp — сколько XP показал счётчик игры (начисляет сервер: shared/lib/intro/introXp.js);
//  • words — все слова лесенки с исходом по проходам; mistakes — слова, в которых человек ошибся (не назвал или назвал не то хотя бы в одном проходе), слабые первыми:
//    у каждого есть всё для memory_seed_word / guestMemory.seedGuestWord — word (ключ слова), moduleId, lessonId (урок-слово). Кладёт их в память этап 4.
// Исход ответа: 'ok' — верно с первой попытки; 'wrong' — было «не то» (даже если потом исправился); 'late' — промолчал / не успел; null — пилюля не выезжала (игру бросили).
import { normText } from '../../player/modules/rotate-phone/wordLaneRecipe.js'
import { introSignal, introMetrics } from './introResult.js'
import { XP_PER_PILL } from '../../player/modules/rotate-phone/wordLaneConfig.js'
import { INTRO_XP_CAP } from '../../../shared/lib/intro/introXp.js'

const resultOf = r => (!r || (!r.hit && !r.miss) ? 'late' : r.hit && !r.miss && !(r.wrong > 0) ? 'ok' : 'wrong')
const trial = (w, pass) => { const r = pass?.first?.[0]; return pass ? { en: w.text, ru: w.translation, step: w.step, topic: 'ladder', result: resultOf(r), ms: Number.isFinite(r?.ms) ? r.ms : null } : null }
const stair = trials => ({ trials, done: true, stop: 'full' })

/**
 * @param {object} res — итог raceSim.reportRace (res.weak: слова проходов с точностью acc: { pct, a, b })
 * @param {object[]} ladder — лесенка [{ text, translation, level: 'A1'…'B2', step: 1…4, moduleId, lessonId }]
 * @param {{ tap?: boolean, ru?: boolean }} o — tap: выбрано «Пальцами»; ru: русская модель слуха готова (нет — проход B шёл тапом)
 */
export function introOutcome(res, ladder = [], { tap = false, ru = true, hud = 0 } = {}) {
  const by = new Map((res?.weak ?? []).map(w => [normText(w.text), w]))
  const tapA = !!tap, tapB = !!tap || !ru
  const words = ladder.map(w => {
    const x = by.get(normText(w.text))
    const a = trial(w, x?.acc?.a), b = trial(w, x?.acc?.b)
    return { word: w.text, translation: w.translation, level: w.level, step: w.step, moduleId: w.moduleId ?? null, lessonId: w.lessonId ?? null, a: a?.result ?? null, b: b?.result ?? null, acc: x?.acc?.pct ?? null, ta: a, tb: b }
  })
  const A = stair(words.map(w => w.ta).filter(Boolean)), B = stair(words.map(w => w.tb).filter(Boolean))
  const signal = { type: 'intro', obs: [...introSignal({ a: A, tap: tapA }).obs, ...introSignal({ b: B, tap: tapB }).obs] }
  const { topics: _t, topic: _p, mode: _m, ...m } = introMetrics({ a: A, b: B, tap: tapA }) // eslint-disable-line no-unused-vars -- тем у лесенки нет
  const bad = r => r === 'wrong' || r === 'late'
  const list = words.map(({ ta: _a, tb: _b, ...w }) => w) // eslint-disable-line no-unused-vars
  const mistakes = list.filter(w => bad(w.a) || bad(w.b)).sort((x, y) => (bad(y.a) + bad(y.b)) - (bad(x.a) + bad(x.b)) || (x.acc ?? 0) - (y.acc ?? 0))
  // XP, который человек видел на счётчике игры: счётчик прибавляет XP_PER_PILL за каждую принятую пилюлю (и в «Допросе у Мии») — берём
  // показание счётчика (hud), но не меньше, чем дают принятые слова двух проходов, и не больше потолка
  const hits = [...by.values()].reduce((n, x) => n + (x.acc?.a?.first?.[0]?.hit ? 1 : 0) + (x.acc?.b?.first?.[0]?.hit ? 1 : 0), 0)
  const xp = Math.min(INTRO_XP_CAP, Math.max(Number.isFinite(hud) && hud > 0 ? Math.floor(hud) : 0, XP_PER_PILL * hits))
  return { v: 1, mode: tapA ? 'tap' : tapB ? 'mixed' : 'voice', tapA, tapB, xp, signal, metrics: { ...m, partial: A.trials.length < ladder.length || B.trials.length < ladder.length }, words: list, mistakes }
}
