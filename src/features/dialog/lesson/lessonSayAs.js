// Английские слова реплик Пита, где разбор по буквам (shared/lib/visemeEnglish.js) даёт не тот рот: «hi» — сомкнутые зубы и «э» вместо широкого «а», «Mikafe» — «эй» вместо «а».
// Для рта (только для него — озвучка и печать не меняются) слово заменяется записью по звучанию русскими буквами: по ним рот идёт точно (visemeLetters.js). Добавляется слово — только если рот явно неверен.
export const SAY_AS = { hi: 'хай', bye: 'бай', mikafe: 'микафэ', to: 'ту', a: 'э', please: 'плииз', one: 'уан', welcome: 'уэлкам', again: 'эгэн', money: 'мани', some: 'сам', very: 'вэри' }

const key = w => String(w ?? '').toLowerCase().replace(/[^a-zа-яё]/g, '')
/** Тайминги слов [{ word, start, end }] → те же, но со словами «как звучат» */
export const forMouth = words => words.map(w => (SAY_AS[key(w.word)] ? { ...w, word: SAY_AS[key(w.word)] } : w))
