// Официальный СТАРТОВЫЙ НАБОР игры «Встряхнём память» (PLAN_RACE_INTEGRATION_FABLE.md, раздел 3 и Q8): фиксированные слова и фразы, которыми прод-план добирает игру вместо чужих модулей и фикстур.
// В память они не пишутся (строки word_memory у них нет — memory_review_word отвечает not_found). ЧЕРНОВИК: состав утверждает владелец (Q8), потом набор переедет в app_settings, а этот файл останется запасным.
// Интерфейс: starterWords() — слова в формате слов плана, starterPhrases() — заготовки фраз { id, text, ru, words: [{ text, translation }] } (в формат plan.phrases их приводит plan/raceStandbyPhrases.starterPhraseList).
const WORDS = [
  ['meet', 'встретить'], ['nice', 'приятно'], ['remember', 'помнить'], ['where', 'где'], ['from', 'откуда'], ['thank', 'спасибо'],
]

const PHRASES = [
  { id: 'starter:nice', text: 'Nice to meet you', ru: 'Приятно познакомиться', words: ['nice', 'meet'] },
  { id: 'starter:where', text: 'Where are you from', ru: 'Откуда ты', words: ['where', 'from'] },
  { id: 'starter:thank', text: 'Thank you', ru: 'Спасибо', words: ['thank'] },
]

const ru = new Map(WORDS)

/** Слова стартового набора: [{ text, translation, due: false, lapses: 0, confusers: [], level: 0, starter: true }] (копии) */
export const starterWords = () => WORDS.map(([text, translation]) => ({ text, translation, due: false, lapses: 0, confusers: [], level: 0, starter: true }))

/** Фразы стартового набора: [{ id, text, ru, words: [{ text, translation }] }] (копии) */
export const starterPhrases = () => PHRASES.map(p => ({ id: p.id, text: p.text, ru: p.ru, words: p.words.map(text => ({ text, translation: ru.get(text) ?? '' })) }))
