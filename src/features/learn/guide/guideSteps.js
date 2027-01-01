// Шаги Пита-проводника во вкладке «Моя память» (рассказ после первой игры). Тексты и голос — те же, что у рассказа
// (features/intro/introFlow.storyOf: четыре фразы владельца + фраза про слова из игры); здесь — только порядок и «куда Пит летит».
// Фраза про слова из игры стоит ПЕРЕД последней: последняя — про ленту, с неё Пит и улетает к вкладке ленты.
//   target — ключ места вкладки (GUIDE_TARGETS) или null: места нет — Пит говорит по центру экрана.

/**
 * Места вкладки: ключ → селекторы по убыванию размера. Берётся первое место, которое помещается на экране вместе с Питом и облачком
 * (guidePlace.pickTarget): на низком экране (320×568) вся лестница не влезает — Пит показывает одну её ступень.
 * Элемента нет на экране (память ещё грузится) — шаг идёт по центру.
 */
export const GUIDE_TARGETS = {
  count: ['.memCount'],                             // круг-счётчик слов: «это твоя память»
  stairs: ['.memStairs', '.memLvl--2'],             // лестница интервалов
  fresh: ['.memLvl--1', '.memLvl--1 .memLvlTop'],   // ступень «новые»: сюда попадают слова из ленты
  main: ['.lrMain', '.lrMain .lrMainTitle'],        // шапка с главным действием: с этих слов и начнём
  feed: ['[data-nav="feed"]'],                      // вкладка ленты на нижней панели
  learn: ['[data-nav="learn"]'],                    // вкладка «Память»: отсюда Пит вылетает
}

const STORY_TARGETS = ['count', 'stairs', 'fresh', 'feed']
const TAIL_TARGET = { mistakesFew: 'main', mistakesMany: 'main' } // «ошибок не было» и «слова были для знакомства» — без места, по центру

/**
 * story — { lines, voice (по строке: адреса файлов или null), tail (ключ фразы про слова или null) } → шаги по порядку показа:
 * [{ id, text, voice, target }]
 */
export function guideSteps(story) {
  const lines = story?.lines ?? [], voice = story?.voice ?? []
  const n = STORY_TARGETS.length
  const base = lines.slice(0, n).map((text, i) => ({ id: STORY_TARGETS[i], text, voice: voice[i] ?? null, target: STORY_TARGETS[i] }))
  if (lines.length <= n || base.length < n) return base
  const tail = { id: 'words', text: lines[n], voice: voice[n] ?? null, target: TAIL_TARGET[story.tail] ?? null }
  return [...base.slice(0, n - 1), tail, base[n - 1]]
}
