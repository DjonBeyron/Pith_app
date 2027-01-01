// План игры-знакомства (первая игра «Встряхни память» для нового пользователя, решения владельца 2026-12-28): лесенка слов (introLadder.js) → план обычной игры в режиме INTRO_ROUND.
// Это та же игра (game: 'race'), а не отдельная: движок, пилюли, три дорожки, попап «Голосом / Пальцами» — прежние. Отличия несёт флаг intro: true (его пропускает rehearsalPlan.normalizePlan):
//  • состав: ТОЛЬКО два прохода конвейера слов и итог (raceOnly.MODES[INTRO_ROUND]) — без «Скажи» и без экзамена; «Допрос у Мии» при ошибках приходит сам, как в обычной игре (решение владельца);
//  • слова: лесенка как есть, от простых к сложным, в обоих проходах (raceWords.sprintWords / catchWords) — без перемешивания, добора и чужих слов (starter: true);
//  • реплики: своё вступление (intro_start / intro_start_tap, raceTexts.raceStartId; плашка этапа — на слове «Начинаю») и итог без прощания (intro/introFinish.js);
//  • «не знаю» и ранняя остановка (только знакомство, у игры поста их нет): план несёт ступени слов introLevels — introPass.js, introStop.js;
//  • память: игра в память не пишет (memoryWrite: false) — слова-ошибки кладёт туда этап 4 по итогу (introOutcome.js).
// Плану нужна фраза (кусок): у знакомства её нет, поэтому куском стоит первое слово лесенки — на экран она не выходит (итог знакомства фразу не показывает), лишней озвучки не тянет.
// Семя одно на всех (INTRO_SEED): одинаковая игра у всех новых пользователей.
import { normalizePlan } from '../../rehearsal/rehearsalPlan.js'
import { INTRO_ROUND } from '../raceOnly.js'
import { introLadder } from './introLadder.js'

export const INTRO_SEED = 'intro-v1'

/** Лесенка → нормализованный план игры; лесенка пуста — null */
export function introPlan(ladder, { seed = INTRO_SEED } = {}) {
  const words = (Array.isArray(ladder) ? ladder : []).filter(w => w?.text && w.translation)
  if (!words.length) return null
  return normalizePlan({
    chunks: [words[0].text], translation: '', seed, source: 'memory', game: 'race', round: INTRO_ROUND, intro: true, starter: true, memoryWrite: false,
    introLevels: words.map(w => w.level ?? 'A1'), // ступень каждого слова: по ним игра знает «не знаю» и раннюю остановку (introPass.js, introStop.js)
    words: words.map(w => ({ text: w.text, translation: w.translation, level: 1, due: false, lapses: 0 })),
  })
}

/** Игра-знакомство целиком: { ok, why, ladder, source, dropped, plan } (не ok — plan null) */
export function buildIntroGame(deps, setting = null) {
  const l = introLadder(deps, setting)
  const plan = l.ok ? introPlan(l.ladder) : null
  return plan ? { ...l, plan } : { ...l, ok: false, why: l.why ?? 'few', plan: null }
}
