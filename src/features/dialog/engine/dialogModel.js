// Формат финала-диалога `pit-dialog` (v1) и его проверка (линтер автора). Диалог — JSON: сцена (Мия — NPC, Пит — коуч на созвоне), целевая фраза
// модуля, ходы главной линии. Ход: { id, label (русское имя хода для разбора Пита: «про размер»), role, ask[], visual, intents[], reprompt[], rephrase[], choices[], hints[3], next }.
// Интент: { id, say (шаблон sayPattern или список), ideal, target, transfer, retry, fillers[], counter, react[], recast[], next }.
// Реплики Мии и Пита — ТОЛЬКО английский. Чистые функции, без React.
import { tokenize } from '../../../shared/lib/speech/speechMatch.js'
import { parsePattern } from '../../../shared/lib/speech/sayPattern.js'
import { expandPattern } from './dialogPattern.js'
import { asList, linesOf } from './dialogLines.js'

export const DIALOG_FORMAT = 'pit-dialog'
export const DIALOG_VERSION = 1
const CYRILLIC = /[Ѐ-ӿ]/
const LINE_FIELDS = ['ask', 'reprompt', 'rephrase', 'choices', 'giveUp']
const INTENT_LINE_FIELDS = ['react', 'recast', 'nearRecast']

const err = (path, text) => ({ level: 'error', path, text })
const warn = (path, text) => ({ level: 'warn', path, text })

/** Все исходящие id следующих ходов хода: turn.next и next каждого интента (строка или список правил) */
export function nextIds(turn) {
  const ids = []
  const take = n => { for (const r of asList(n)) { const g = typeof r === 'object' && r ? r.goto : r; if (g && g !== 'end') ids.push(g) } }
  take(turn.next)
  for (const it of turn.intents ?? []) take(it.next)
  return ids
}

function containsSeq(tokens, seq) {
  if (!seq.length) return false
  for (let i = 0; i + seq.length <= tokens.length; i++) if (seq.every((w, k) => tokens[i + k] === w)) return true
  return false
}

/** Ходы, достижимые из start */
export function reachable(dialog) {
  const byId = new Map(dialog.turns.map(t => [t.id, t]))
  const seen = new Set()
  const stack = [dialog.start]
  while (stack.length) {
    const id = stack.pop()
    if (seen.has(id) || !byId.has(id)) continue
    seen.add(id)
    stack.push(...nextIds(byId.get(id)))
  }
  return seen
}

/** @returns {{ level: 'error'|'warn', path: string, text: string }[]} — пусто = диалог годится */
export function validateDialog(d) {
  const p = []
  if (!d || typeof d !== 'object') return [err('', 'диалог не объект')]
  if (d.format !== DIALOG_FORMAT) p.push(err('format', `format должен быть «${DIALOG_FORMAT}»`))
  if (d.v !== DIALOG_VERSION) p.push(err('v', `версия формата должна быть ${DIALOG_VERSION}`))
  if (!Array.isArray(d.turns) || !d.turns.length) return [...p, err('turns', 'нет ходов')]
  const ids = d.turns.map(t => t?.id)
  const idSet = new Set(ids)
  if (ids.some(i => !i)) p.push(err('turns', 'у хода нет id'))
  if (idSet.size !== ids.length) p.push(err('turns', 'id ходов повторяются'))
  if (!idSet.has(d.start)) p.push(err('start', `стартового хода «${d.start}» нет`))
  const phrase = d.target?.phrase
  const target = tokenize(phrase)
  if (!target.length) p.push(err('target.phrase', 'не задана целевая фраза модуля'))
  let targetIntents = 0
  let hasTransfer = false
  const corpus = []
  d.turns.forEach((t, ti) => {
    const at = `turns[${ti}]`
    if (!linesOf(t.ask).length) p.push(err(`${at}.ask`, 'нет вопроса Мии'))
    if (!t.visual) p.push(warn(`${at}.visual`, 'нет картинки хода — правило: каждый вопрос визуален'))
    if (!(t.intents ?? []).length) p.push(err(`${at}.intents`, 'нет допустимых ответов'))
    for (const f of LINE_FIELDS) for (const l of linesOf(t[f])) {
      corpus.push(...tokenize(l.text))
      if (CYRILLIC.test(l.text)) p.push(err(`${at}.${f}`, `русский в реплике: «${l.text}»`))
      if (['ask', 'rephrase', 'reprompt', 'choices'].includes(f) && target.length && containsSeq(tokenize(l.text), target)) p.push(warn(`${at}.${f}`, 'вопрос раскрывает целевую фразу заранее'))
    }
    ;(t.hints ?? []).forEach((h, hi) => { if (CYRILLIC.test(String(h?.text ?? h))) p.push(err(`${at}.hints[${hi}]`, 'русский в подсказке')) })
    ;(t.intents ?? []).forEach((it, ii) => {
      const ip = `${at}.intents[${ii}]`
      if (!it.id) p.push(err(ip, 'у интента нет id'))
      const srcs = asList(it.say)
      if (!srcs.length) p.push(err(`${ip}.say`, 'нет шаблона ответа'))
      for (const src of srcs) {
        const parsed = parsePattern(src)
        if (!parsed.ok) { p.push(err(`${ip}.say`, `шаблон «${src}»: ${parsed.error}`)); continue }
        if (expandPattern(src, { fillers: it.fillers }).open) p.push(warn(`${ip}.say`, `шаблон «${src}» открытый (* без заполнителей) — ход пойдёт на системное распознавание`))
        corpus.push(...parsed.elements.flatMap(e => (e.kind === 'lit' ? e.tokens : e.kind === 'alt' ? e.options.flat() : [])))
      }
      for (const f of INTENT_LINE_FIELDS) for (const l of linesOf(it[f])) {
        corpus.push(...tokenize(l.text))
        if (CYRILLIC.test(l.text)) p.push(err(`${ip}.${f}`, `русский в реплике: «${l.text}»`))
      }
      if (it.target) { targetIntents++; if (!it.ideal) p.push(warn(ip, 'у целевого интента нет ideal — не будет «почти» и автоподсказок')) }
      if (it.transfer) hasTransfer = true
      for (const n of nextIds({ next: it.next })) if (!idSet.has(n)) p.push(err(`${ip}.next`, `хода «${n}» нет`))
    })
    for (const n of nextIds({ next: t.next })) if (!idSet.has(n)) p.push(err(`${at}.next`, `хода «${n}» нет`))
  })
  if (!targetIntents) p.push(err('turns', 'ни один интент не помечен target — целевую фразу негде сказать'))
  if (!hasTransfer) p.push(warn('turns', 'нет хода-переноса (transfer): без него фраза остаётся заученной'))
  if (idSet.has(d.start)) {
    const seen = reachable(d)
    for (const t of d.turns) if (!seen.has(t.id)) p.push(warn(`turns.${t.id}`, `ход «${t.id}» недостижим из старта`))
  }
  const have = new Set(corpus)
  for (const w of d.target?.words ?? []) {
    if (!tokenize(w).every(x => have.has(x))) p.push(warn('target.words', `слово модуля «${w}» не встречается в диалоге`))
  }
  return p
}
