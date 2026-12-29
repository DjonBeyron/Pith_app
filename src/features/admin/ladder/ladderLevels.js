// Подсказка уровня слова в форме «Лесенка первой игры»: сначала словарь CEFR-J (cefr/cefrLookup.js), нет в словаре — прежняя
// подсказка по сложности фразы, для своего слова — подсказки нет («выбери сам»). Это только подсказка: уровень ставит админ.
import { cefrLevel } from './cefr/cefrLookup.js'

/** Уровень слова по словарю или null (словарь не загружен / слова в нём нет) */
export const dictLevel = (word, cefr) => cefrLevel(word, cefr)?.level ?? null

/** Слова для выбора с уровнем из словаря: у каждого level — словарь, иначе по сложности фразы; dict — уровень словаря или null */
export const poolWithDict = (pool, cefr) => pool.map(p => { const dict = dictLevel(p.word, cefr); return { ...p, level: dict ?? p.level, dict } })

/** Строки автоподбора с уровнями из словаря (нет в словаре — уровень автоподбора) */
export const rowsWithDict = (rows, cefr) => rows.map(r => ({ ...r, level: dictLevel(r.word, cefr) ?? r.level }))

/** Строки для показа с пометкой dict — что говорит словарь про это слово */
export const viewWithDict = (view, cefr) => view.map(r => ({ ...r, dict: dictLevel(r.word, cefr) }))
