// План настоящей игры «Встряхни память» на словах поста (решение владельца 2026-12-29) — тем же приёмом, что игра-знакомство
// (pitrace/intro/introPlan.js): это та же игра (game: 'race') в коротком составе знакомства — два прохода конвейера слов и итог,
// слова как есть, без чужих слов и добора (intro: true, starter: true), в память игра не пишет (memoryWrite: false).
// Свой флаг post: true отличает её от знакомства: Пит не говорит «теперь я знаю, с чего начать», строки XP за первую игру нет,
// кнопка итога — «Готово» (ветки под plan.post в useRaceActs / useRehearsalActs / RaceSummary). XP игра не даёт — счётчик XP скрыт (posts-game.css).
import { normalizePlan } from '../rehearsal/rehearsalPlan.js'
import { INTRO_ROUND } from '../pitrace/raceOnly.js'

/** words — postCheck.raceItems: [{ text, translation }] (6–8 слов); seed — семя игры (пост) → нормализованный план или null */
export function postPlan(words, seed = 'post') {
  const list = (Array.isArray(words) ? words : []).filter(w => w?.text && w.translation)
  if (!list.length) return null
  return normalizePlan({
    chunks: [list[0].text], translation: '', seed: `post-${seed}`, source: 'memory', game: 'race', round: INTRO_ROUND, intro: true, post: true, starter: true, memoryWrite: false,
    words: list.map(w => ({ text: w.text, translation: w.translation, level: 1, due: false, lapses: 0 })),
  })
}
