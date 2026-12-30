// Итог игры-знакомства → то, что нужно следующим этапам (решения владельца 2026-12-28, один проход — 2026-12-30). Чистая функция от счёта игры (raceSim.reportRace) и лесенки (introLadder.js).
// Проход в знакомстве ОДИН: Пит говорит английское слово — ученик выбирает (тап) или говорит (голос) перевод (в счёте игры это проход B, acc.b).
//  • правило уровня «больше половины слов уровня верно — уровень взят» (levelTaken): при трёх словах — два из трёх, при двух — оба, при одном — оно само.
//    Взятый уровень засчитывается целиком (случайная ошибка в нём не тянет оценку вниз), невзятый — целиком нет (случайное попадание не тянет вверх);
//  • signal — наблюдения для модели уровня (introResult.introSignal → levelModel.applySignal, тип 'intro'): каждое слово — наблюдение по правилу уровня и по ОБЕИМ осям
//    (слово на слух → перевод проверяет и словарь, и слух; вес оси слуха меньше — EAR_SHARE). Вес ответа тапом меньше голоса;
//  • metrics — introResult.introMetrics (сколько слов, исходы, среднее время, потолок CEFR, режим) + taken (какие уровни взяты) и level (верхний взятый подряд от A1, null — ни одного);
//  • xp — сколько XP показал счётчик игры (начисляет сервер: shared/lib/intro/introXp.js);
//  • words — все слова лесенки с исходом (b; a — всегда null: обратного прохода нет, поле оставлено для прежних итогов); mistakes — слова, в которых человек ошибся, слабые первыми:
//    у каждого есть всё для memory_seed_word / guestMemory.seedGuestWord — word (ключ слова), moduleId, lessonId (урок-слово). Кладёт их в память этап 4.
// Исход ответа: 'ok' — верно с первой попытки; 'wrong' — было «не то» (даже если потом исправился); 'late' — промолчал / не успел; null — пилюля не выезжала (игру бросили).
import { normText } from '../../player/modules/rotate-phone/wordLaneRecipe.js'
import { introSignal, introMetrics } from './introResult.js'
import { XP_PER_PILL } from '../../player/modules/rotate-phone/wordLaneConfig.js'
import { INTRO_XP_CAP } from '../../../shared/lib/intro/introXp.js'
import { CEFR } from './introLadder.js'

const resultOf = r => (!r || (!r.hit && !r.miss) ? 'late' : r.hit && !r.miss && !(r.wrong > 0) ? 'ok' : 'wrong')
const trial = (w, pass) => { const r = pass?.first?.[0]; return pass ? { en: w.text, ru: w.translation, step: w.step, topic: 'ladder', result: resultOf(r), ms: Number.isFinite(r?.ms) ? r.ms : null } : null }
const stair = trials => ({ trials, done: true, stop: 'full' })

/** Какие уровни взяты: { A1: true | false, … } — только уровни, слова которых выезжали. Взят — верных больше половины */
export function levelTaken(trials) {
  const out = {}
  for (const level of CEFR) {
    const mine = trials.filter(t => t.step === CEFR.indexOf(level) + 1)
    if (mine.length) out[level] = mine.filter(t => t.result === 'ok').length * 2 > mine.length
  }
  return out
}
/** Верхний уровень, взятый подряд от самого простого из сыгранных; ни одного — null */
export function topLevel(taken) {
  let top = null
  for (const level of CEFR) { if (!(level in taken)) continue; if (!taken[level]) break; top = level }
  return top
}

/**
 * @param {object} res — итог raceSim.reportRace (res.weak: слова прохода с точностью acc: { pct, b })
 * @param {object[]} ladder — лесенка [{ text, translation, level: 'A1'…'B2', step: 1…4, moduleId, lessonId }]
 * @param {{ tap?: boolean, ru?: boolean }} o — tap: выбрано «Пальцами»; ru: русская модель слуха готова (нет — игра шла тапом)
 */
export function introOutcome(res, ladder = [], { tap = false, ru = true, hud = 0 } = {}) {
  const by = new Map((res?.weak ?? []).map(w => [normText(w.text), w]))
  const byTap = !!tap || !ru
  const words = ladder.map(w => {
    const x = by.get(normText(w.text))
    const b = trial(w, x?.acc?.b)
    return { word: w.text, translation: w.translation, level: w.level, step: w.step, moduleId: w.moduleId ?? null, lessonId: w.lessonId ?? null, a: null, b: b?.result ?? null, acc: x?.acc?.pct ?? null, tb: b }
  })
  const B = stair(words.map(w => w.tb).filter(Boolean))
  const taken = levelTaken(B.trials)
  const ruled = stair(B.trials.map(t => ({ ...t, result: taken[CEFR[t.step - 1]] ? 'ok' : t.result === 'ok' ? 'wrong' : t.result }))) // по правилу уровня
  const signal = { type: 'intro', obs: [...introSignal({ a: ruled, tap: byTap }).obs, ...introSignal({ b: ruled, tap: byTap }).obs] }
  const m = introMetrics({ a: B, b: B, tap: byTap })
  delete m.topics; delete m.topic; delete m.mode // тем у лесенки нет
  const one = { ...m, words: B.trials.length, ok: m.ok / 2, wrong: m.wrong / 2, unknown: m.unknown / 2, late: m.late / 2 } // проход один: метрики считали его дважды (как словарь и как слух)
  const bad = r => r === 'wrong' || r === 'late'
  const list = words.map(({ tb: _b, ...w }) => w) // eslint-disable-line no-unused-vars
  const mistakes = list.filter(w => bad(w.b)).sort((x, y) => (x.acc ?? 0) - (y.acc ?? 0))
  // XP, который человек видел на счётчике игры: счётчик прибавляет XP_PER_PILL за каждую принятую пилюлю — берём показание счётчика (hud),
  // но не меньше, чем дают принятые слова прохода, и не больше потолка
  const hits = [...by.values()].reduce((n, x) => n + (x.acc?.b?.first?.[0]?.hit ? 1 : 0), 0)
  const xp = Math.min(INTRO_XP_CAP, Math.max(Number.isFinite(hud) && hud > 0 ? Math.floor(hud) : 0, XP_PER_PILL * hits))
  return { v: 2, mode: byTap ? 'tap' : 'voice', tapA: byTap, tapB: byTap, xp, signal, metrics: { ...one, taken, level: topLevel(taken), partial: B.trials.length < ladder.length }, words: list, mistakes }
}
