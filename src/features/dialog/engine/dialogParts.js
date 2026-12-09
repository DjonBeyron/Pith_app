// «Режим частей» финала-диалога (владелец 2026-12-04): диалог строится НЕ вокруг целевой фразы модуля целиком, а вокруг её частей — слов и гибких конструкций
// (target.parts: ["I'm trying to", 'both']). Разговор естественный: часть фразы звучит там, где она уместна. Что меняется в таком диалоге:
//  • опоры появляются после заминки / молчания / тапа по Питу (до v3.3.484 — с начала хода) — варианты ответа слева от Мии (dialogNudge.nudgeOptions), а не после заминки;
//  • смысл всегда двигает вперёд: понятный ответ не отвергается ради «нужной» фразы;
//  • переспрос как у живого человека: не поняла — Мия УГАДЫВАЕТ и уточняет («Large, right?»), достаточно сказать yes; «no» — называет варианты; снова непонятно — решает сама.
// Пометки ответов прежние: target — ответ, в котором звучит слово или кусок фразы («Both, please»), transfer — гибкая рамка («I'm trying to …»). Чистые функции.
import { tokenize } from '../../../shared/lib/speech/speechMatch.js'
import { asList, linesOf } from './dialogLines.js'

export const isParts = dialog => (dialog?.target?.parts ?? []).length > 0

/** Шаблон ответа простыми словами: необязательные слова убраны, из «a|b» взято первое — «(a)? (large|big) (one)?» → «large» */
export const plainAnswer = say => String(say ?? '').replace(/\([^()]*\)\?/g, ' ').replace(/\(([^()|]*)\|[^()]*\)/g, '$1').replace(/[()]/g, '').replace(/\s+/g, ' ').trim()

/** Ответ интента «как его сказать»: эталон или первый шаблон простыми словами */
export const sampleOf = it => it.ideal ?? plainAnswer(asList(it.say)[0]).replace(/\*\*/g, '…')

const wordsOf = it => new Set([...tokenize(it.ideal ?? ''), ...asList(it.say).flatMap(src => tokenize(String(src).replace(/[()|?*]/g, ' ')))])

/** Что Мия «расслышала»: ответ хода, с которым у услышанного больше общих слов; ничего общего — ответ по умолчанию (turn.pickIntent или первый, ведущий дальше) */
export function guessIntent(turn, heard) {
  const moving = (turn.intents ?? []).filter(i => !i.retry)
  const said = tokenize(heard)
  let best = null, score = 0
  for (const it of moving) { const w = wordsOf(it), n = said.filter(x => w.has(x)).length; if (n > score) { best = it; score = n } }
  return best ?? moving.find(i => i.id === turn.pickIntent) ?? moving[0] ?? null
}

const cap = s => s.charAt(0).toUpperCase() + s.slice(1)

/** Уточнение Мии про угаданный ответ: своё (intent.confirm) или «<Ответ>, right?» */
export const confirmLines = it => (linesOf(it?.confirm).length ? linesOf(it.confirm) : [{ text: `${cap(sampleOf(it))}, right?` }])
