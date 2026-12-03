// Подсказки Пита «на созвоне» в финале-диалоге. Огоньки — те же три, что у финала сейчас (HINT_LIMIT из useFinalHints.js: ≤ 3 → золотой билет,
// 0 → «Чистый финал»). Огонёк тратится ОДИН раз на ход — при первом обращении за помощью в этом ходу; дальше в том же ходу ступени бесплатны,
// но глубина помощи записывается (helpLevel). Ступени: 1 — начало фразы, 2 — фраза с «дыркой», 3 — образец целиком («повторяй за мной»).
// Тон Пита — подколка над ситуацией, не над учеником; варианты идут по кругу; объяснение по-русски, фраза для речи по-английски. Чистые функции, без React.
import { HINT_LIMIT } from '../../player/useFinalHints.js'
import { pickLine, lineOf } from './dialogLines.js'

export { HINT_LIMIT }
export const MAX_LEVEL = 3

/** Подколки Пита по ступеням — ПО-РУССКИ (владелец 2026-12-01: «всё объяснение на русском, на английском только то, что нужно сказать»): за подколкой идёт английская подсказка (hintChunk).
 *  Тексты озвучиваются: без точек, многоточий, восклицательных знаков и тире, только запятые и «?» (правило озвучки реплик Пита) */
export const TEASE = {
  1: ['Уже подсказка? Ладно, ладно, начни с', 'Нужна помощь? Хорошо, начинается так', 'Я с тобой, начни с'],
  2: ['Почти, звучит так', 'Ладно, ещё помощь, заполни пропуск', 'Совсем рядом, закончи вот это'],
  3: ['Ладно, вытащу, говори со мной', 'Хорошо, на этот раз вместе', 'Сначала послушай, потом повтори за мной'],
  // ход без «правильной фразы» (выбор размера, напитка): подсказывать нечего, Пит только подбадривает, варианты называет Мия
  pick: ['Лёгкий вопрос, просто выбери', 'Без стресса, выбери одно', 'Давай, ты справишься'],
}

/** Подколки диалога: свои (dialog.pit.tease, по ступеням) поверх стандартных; пустой список ступени — стандартный */
export const teaseOf = own => Object.fromEntries(Object.keys(TEASE).map(k => [k, Array.isArray(own?.[k]) && own[k].filter(Boolean).length ? own[k].filter(Boolean) : TEASE[k]]))

const words = phrase => String(phrase ?? '').replace(/[.!?]+$/g, '').split(/\s+/).filter(Boolean)

/** Автоподсказка из целевой фразы: ступень 1 — первые слова, 2 — без последнего слова + «___», 3 — вся фраза */
export function autoHint(phrase, level) {
  const w = words(phrase)
  if (!w.length) return ''
  if (level >= 3) return w.join(' ')
  if (level === 2) return w.length > 1 ? `${w.slice(0, w.length - 1).join(' ')} ___` : '___'
  return `${w.slice(0, Math.min(2, Math.max(1, Math.ceil(w.length / 2)))).join(' ')}`
}

/** Фраза-цель хода: идеал целевого интента; нет целевого — идеал первого интента с эталоном; иначе null (у хода нет «правильной фразы», помощь — варианты) */
export const turnTarget = turn => (turn.intents ?? []).find(it => it.target && it.ideal)?.ideal ?? (turn.intents ?? []).find(it => it.ideal)?.ideal ?? null

/** Текст ступени: ручной (turn.hints[level-1]) или автоматический по фразе-цели */
export function hintChunk(turn, level) {
  const manual = turn.hints?.[level - 1]
  if (manual) return lineOf(manual).text
  const target = turnTarget(turn)
  return target ? autoHint(target, level) : ''
}

/** Сводка по огонькам: used — сколько ходов брали помощь */
export function lightsInfo(state) {
  const used = state.lights.length
  return { used, left: Math.max(0, HINT_LIMIT - used), over: used > HINT_LIMIT, ticketOk: true, clean: used === 0 } // v3.3.428: билет за прохождение всегда, помощь не наказывается; «Чистый финал» (0 подсказок) — бонус
}

/** Отметить, что в ходе брали помощь (один огонёк на ход). Мутирует переданное состояние (копия состояния — забота вызывающего) */
export function markLight(state, turnId) {
  if (!state.lights.includes(turnId)) state.lights.push(turnId)
}

/**
 * Запрос помощи. Углубляет ступень хода; первый запрос в ходе тратит огонёк. Мутирует state.
 * @returns {{ level: number, lead: object, chunk: string, costsLight: boolean, lights: object }}
 */
export function requestHelp(state, turn, seed = 0, own = null) {
  const tease = teaseOf(own)
  const level = Math.min(MAX_LEVEL, (state.helpLevel[turn.id] ?? 0) + 1)
  const costsLight = !state.lights.includes(turn.id)
  state.helpLevel[turn.id] = level
  markLight(state, turn.id)
  const chunk = hintChunk(turn, level)
  const picked = pickLine(chunk ? tease[level] : tease.pick, chunk ? `tease${level}` : 'teasePick', state.memory, seed)
  state.memory = picked.memory
  return { level, lead: picked.line, chunk, costsLight, lights: lightsInfo(state) }
}
