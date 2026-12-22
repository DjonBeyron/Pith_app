// Цвета слов в подсказках хода (владелец 2026-12-21): у всех пилюль обводка жёлтая и обычный текст; зелёным — только слова модуля внутри фразы; ответ согласия («Yes, please», «Sure, a cola»,
// «Okay, a salad») — пилюля целиком зелёная (текст и зеленоватая подложка). Чистые функции: разбиение текста на слова модуля / обычные и признак согласия.
const norm = w => String(w).toLowerCase().replace(/[’‘]/g, "'")
const core = t => t.replace(/^[^\p{L}']+|[^\p{L}']+$/gu, '') // слово без знаков по краям: «to…» → «to», «please!» → «please»

/** Слова модуля (moduleWords урока: ["I'm", 'trying', 'to', 'please', 'both'], допустимы и фразы — берутся их слова) → Set для сравнения без регистра */
export const wordSet = words => new Set((words ?? []).flatMap(w => String(w).split(/\s+/)).map(w => norm(core(w))).filter(Boolean))

/** Текст → [{ t, space: true } | { t, mod: boolean }] по порядку, без потерь (склейка t даёт исходный текст). Слово со знаками («please!», «to…») целиком одного цвета; mod — слово из words. */
export function splitModuleWords(text, words) {
  const set = words instanceof Set ? words : wordSet(words)
  return String(text ?? '').split(/(\s+)/).filter(s => s !== '').map(t => (/^\s+$/.test(t) ? { t, space: true } : { t, mod: set.has(norm(core(t))) }))
}

/** Ответ согласия: фраза начинается с yes / yeah / sure / okay (в данных сцены так выглядят все «да»-ответы предложений: Yes, please; Sure, a cola; Okay, a salad). Явный c.agree главнее. */
export const isAgree = c => !!c?.agree || /^\s*(yes|yeah|sure|okay|ok)\b/i.test(c?.text ?? '')
