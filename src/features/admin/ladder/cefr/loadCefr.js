import { buildCefr } from './cefrLookup.js'

// Ленивая загрузка словаря уровней CEFR-J: отдельный кусок сборки, грузится только когда админ открыл форму лесенки —
// в приложение ученика словарь не попадает. Никогда не бросает: не загрузился — null (форма работает без подсказок).
// Условия словаря требуют ссылку на источник — CEFR_CREDIT показывается под формой (AdminLadderCard.jsx).
export const CEFR_CREDIT = 'Подсказки уровней: CEFR-J Wordlist Version 1.5, сост. Yukio Tono, Tokyo University of Foreign Studies (cefr-j.org).'

let pending = null
/** → Promise<Map слово → уровень | null> */
export function loadCefr() {
  pending ??= import('./cefrj-words.json').then(m => buildCefr(m.default ?? m)).catch(() => { pending = null; return null })
  return pending
}
