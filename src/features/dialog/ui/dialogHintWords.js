// Подсказки хода (владелец 2026-12-21): текст у всех пилюль одного цвета; у ответа согласия («Yes, please», «Sure, a cola», «Okay, a salad») — только зелёная РАМКА, у остальных жёлтая. Чистые функции.

/** Текст → [{ t, space }] по порядку без потерь: слова — ячейки шифра (useCipherReveal.js), пробелы — точки переноса */
export function splitWords(text) {
  return String(text ?? '').split(/(\s+)/).filter(s => s !== '').map(t => ({ t, space: /^\s+$/.test(t) }))
}

/** Ответ согласия: фраза начинается с yes / yeah / sure / okay (в данных сцены так выглядят все «да»-ответы предложений: Yes, please; Sure, a cola; Okay, a salad). Явный c.agree главнее. */
export const isAgree = c => !!c?.agree || /^\s*(yes|yeah|sure|okay|ok)\b/i.test(c?.text ?? '')
