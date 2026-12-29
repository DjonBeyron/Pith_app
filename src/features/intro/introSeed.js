// Слова-ошибки игры-знакомства → в память (этап 4): самые трудные первыми, не больше MISTAKES_SEED_MAX (introTexts.mistakesToSeed).
// Вошедшему — RPC memory_seed_word, гостю — локально (memorySeedApi.seedMemoryWord сам различает). Никогда не бросает.
// → { words: [слова, которые ТОЧНО легли в память], total: сколько ошибок было в игре, failed: сколько не записалось }
// Повторный вызов безопасен: слово, которое уже в памяти, сервер и гость считают записанным (ok) и не дублируют.
import { seedMemoryWord } from '../../shared/api/memorySeedApi.js'
import { mistakesToSeed } from '../../shared/lib/intro/introTexts.js'

export async function seedMistakes(outcome, { seed = seedMemoryWord } = {}) {
  const mistakes = Array.isArray(outcome?.mistakes) ? outcome.mistakes : []
  const list = mistakesToSeed(mistakes).filter(m => m?.word)
  const res = await Promise.all(list.map(async m => {
    try { return (await seed(m.word, m.moduleId ?? null))?.ok === true } catch { return false }
  }))
  const words = list.filter((_, i) => res[i]).map(m => m.word)
  return { words, total: mistakes.length, failed: list.length - words.length }
}

/** То же, но не дольше ms: не успело — { words: [], total, failed, late: true } (Пит о словах не говорит; запись при этом может ещё дойти) */
export function seedWithin(promise, ms, total = 0) {
  return new Promise(resolve => {
    const t = setTimeout(() => resolve({ words: [], total, failed: 0, late: true }), ms)
    promise.then(r => { clearTimeout(t); resolve(r) })
  })
}
