// Формат финала-диалога `pit-dialog` (v1) и его проверка (линтер автора). Диалог — JSON: сцена (Мия — NPC, Пит — коуч на созвоне), целевая фраза
// модуля, ходы главной линии. Ход: { id, label (русское имя хода для разбора Пита: «про размер»), role, ask[], visual, intents[], reprompt[], rephrase[], choices[], hints[3], next }.
// Интент: { id, say (шаблон sayPattern или список), ideal, also[] (другие формы того же ответа — для опор в режиме частей), target, transfer, retry, fillers[], counter, react[], recast[], nearPrompt[] (побуждение на «почти верно»), nearRecast[] (пересказ вторым), next }.
// Ход ещё: must: true — ОБЯЗАТЕЛЬНЫЙ ход: дальше ведёт только сказанный ответ (Мия не угадывает и не выбирает сама, переспрашивает сколько нужно; ответы-возвраты retry оставляют в ходе).
// Ответ ещё: fresh: true — «каждый раз новое»: подстановку (fillers), уже прозвучавшую в сцене, Мия второй раз не принимает и отвечает dialog.side.again («You said that! Another reason?»), ход остаётся.
// Ход ещё: pick[] (что говорит Мия, когда сама выбирает после двух непонятных ответов), pickIntent (какой ответ она выбирает; по умолчанию первый обычный).
// revisit: { brief: { ru }, start, turns } — второе содержание той же сцены для визита через два дня (revisit/dialogRevisit.js).
// Режим частей (target.parts: ["I'm trying to", 'both'] — dialogParts.js): диалог использует слова и конструкции целевой фразы по отдельности; у ответа ещё confirm[] (уточнение Мии «Large, right?»),
// icon (картинка варианта), hint: false (не показывать среди вариантов). Реплики Мии и Пита — ТОЛЬКО английский. Чистые функции, без React.
import { missingGloss } from './dialogGloss.js'
import { tokenize } from '../../../shared/lib/speech/speechMatch.js'
import { parsePattern } from '../../../shared/lib/speech/sayPattern.js'
import { expandPattern } from './dialogPattern.js'
import { asList, linesOf } from './dialogLines.js'
import { isParts } from './dialogParts.js'
import { circleText } from '../circleText.js'
import { lintMeta } from './dialogLintMeta.js'
import { lintLesson } from './dialogLintLesson.js'

export const DIALOG_FORMAT = 'pit-dialog'
export const DIALOG_VERSION = 1
const CYRILLIC = /[Ѐ-ӿ]/
const LINE_FIELDS = ['ask', 'reprompt', 'rephrase', 'choices', 'giveUp', 'pick']
const INTENT_LINE_FIELDS = ['react', 'recast', 'nearRecast', 'nearPrompt', 'confirm']

const err = (path, text) => ({ level: 'error', path, text })
const warn = (path, text) => ({ level: 'warn', path, text })
const MAX_CIRCLE_CHARS = 300 // кружок — один аудиофайл (circleText.js): длинный текст — длинный кружок

/** Все исходящие id следующих ходов хода: turn.next и next каждого интента (строка или список правил) */
export function nextIds(turn) {
  const ids = []
  const take = n => { for (const r of asList(n)) { const g = typeof r === 'object' && r ? r.goto : r; if (Array.isArray(g)) take(g); else if (g && g !== 'end') ids.push(g) } } // goto — id или вложенный список правил
  take(turn.next)
  for (const it of turn.intents ?? []) take(it.next)
  return ids
}

function containsSeq(tokens, seq) {
  if (!seq.length) return false
  for (let i = 0; i + seq.length <= tokens.length; i++) if (seq.every((w, k) => tokens[i + k] === w)) return true
  return false
}

/** Реплика выдаёт целевую фразу: содержит её целиком или без подлежащего («You are trying to please both» выдаёт «I'm trying to please both») */
export function revealsTarget(tokens, target) {
  return containsSeq(tokens, target) || (target.length >= 4 && containsSeq(tokens, target.slice(-Math.max(3, target.length - 2)))) // хвост без подлежащего: «I'm» разбирается в «i am», а Мия говорит «you are» — сравниваем «trying to please both»
}

/** Вопрос-выбор («Cheese or pepperoni?», «Cheese? Pepperoni?»): на него естественно ответить одним словом */
export const isChoiceQuestion = text => { const t = String(text ?? ''); return /\bor\b/i.test(t) || ((t.match(/\?/g) ?? []).length >= 2 && !/\b(why|what|how)\b/i.test(t)) } // два вопроса подряд — выбор, если среди них нет «почему / что / как»

const FUNCTION_WORDS = new Set(['i', 'am', 'to', 'a', 'an', 'the', 'you', 'are', 'is', 'it', 'do', 'not', 'of', 'in', 'on', 'my', 'me'])

/** Слова целевой фразы, которые нигде не звучат ОТДЕЛЬНО от неё: ни в репликах Мии, ни в ответах ходов без целевой фразы (ответы-переносы не в счёт — там та же рамка).
 *  Правило владельца 2026-12-03: слова фразы должны работать в сцене и сами по себе, а не только внутри фразы */
export function looseWords(dialog, target) {
  const heard = new Set()
  for (const t of dialog.turns ?? []) {
    if ((t.intents ?? []).some(it => it.target)) continue
    for (const f of LINE_FIELDS) for (const l of linesOf(t[f])) tokenize(l.text).forEach(w => heard.add(w))
    for (const it of t.intents ?? []) {
      for (const f of INTENT_LINE_FIELDS) for (const l of linesOf(it[f])) tokenize(l.text).forEach(w => heard.add(w))
      if (!it.transfer) for (const src of asList(it.say)) tokenize(String(src).replace(/[()|?*]/g, ' ')).forEach(w => heard.add(w))
    }
  }
  return [...new Set(target)].filter(w => !FUNCTION_WORDS.has(w) && !heard.has(w))
}

/** Можно ли дойти от старта до конца, ни разу не дав ответ с пометкой flag ('target' | 'transfer'): идём только по принимаемым ответам без этой пометки (возвраты retry хода не двигают) */
export function canSkip(dialog, flag) {
  const byId = new Map(dialog.turns.map(t => [t.id, t]))
  const seen = new Set()
  const stack = [dialog.start]
  while (stack.length) {
    const t = byId.get(stack.pop())
    if (!t || seen.has(t.id)) continue
    seen.add(t.id)
    const moving = (t.intents ?? []).filter(it => !it.retry)
    const outs = (moving.length ? moving.filter(it => !it[flag]).map(it => it.next ?? t.next) : [t.next])
      .flatMap(n => asList(n).length ? asList(n).map(r => (typeof r === 'object' && r ? r.goto : r)) : [null])
    if (outs.some(o => o == null || o === 'end')) return true
    stack.push(...outs)
  }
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

/** @returns {{ level: 'error'|'warn', path: string, text: string }[]} — пусто = диалог годится. Сцена (ходы, фраза) — здесь; обвязка (id, просьба Пита, картинки, переводы, чат) — dialogLintMeta.js; репетиция — dialogLintLesson.js */
export function validateDialog(d, opts = {}) { // opts.takenIds — id финалов других уроков (dialogLintOwn.js)
  const p = validateScene(d)
  return p.some(x => x.path === '' || (x.path === 'turns' && x.text === 'нет ходов')) ? p : [...p, ...lintMeta(d, opts), ...lintLesson(d)]
}

function validateScene(d) {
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
  const parts = isParts(d) // режим частей: фраза целиком не обязательна, проверки «фраза не выдана заранее / её нельзя обойти» не нужны
  const said = [] // слова ответов с пометкой target / transfer — по ним проверяется, что каждая часть фразы где-то звучит
  const target = tokenize(phrase)
  if (!target.length) p.push(err('target.phrase', 'не задана целевая фраза модуля'))
  let targetIntents = 0
  let hasTransfer = false
  let transferTurns = 0, transferShown = 0
  const corpus = []
  d.turns.forEach((t, ti) => {
    const at = `turns[${ti}]`
    if (!linesOf(t.ask).length) p.push(err(`${at}.ask`, 'нет вопроса собеседника'))
    if (!t.visual && !(t.id === d.start && t.role === 'warmup') && t.role !== 'close') p.push( // первый ход-приветствие (Hi! → Hi) и прощание (role close) картинки не требуют: выбора в них нет
      warn(`${at}.visual`, 'нет картинки хода — правило: каждый вопрос визуален'))
    if (!(t.intents ?? []).length) p.push(err(`${at}.intents`, 'нет допустимых ответов'))
    for (const f of LINE_FIELDS) for (const l of linesOf(t[f])) {
      corpus.push(...tokenize(l.text))
      if (CYRILLIC.test(l.text)) p.push(err(`${at}.${f}`, `русский в реплике: «${l.text}»`))
      if (['ask', 'rephrase', 'reprompt', 'choices'].includes(f) && target.length && revealsTarget(tokenize(l.text), target)) p.push(warn(`${at}.${f}`, 'вопрос раскрывает целевую фразу заранее'))
    }
    const goal = (t.intents ?? []).some(it => it.target)
    if (goal && !parts && linesOf(t.ask).some(l => isChoiceQuestion(l.text))) p.push(warn(`${at}.ask`, 'целевой ход задан вопросом-выбором: на него естественно ответить одним словом, фраза не понадобится — спроси «почему» или «что ты пытаешься сделать»'))
    if (t.must && !(t.intents ?? []).some(it => !it.retry)) p.push(err(`${at}.must`, 'обязательный ход без ответа, ведущего дальше, — сцену не пройти'))
    if (t.pickIntent && !(t.intents ?? []).some(it => it.id === t.pickIntent)) p.push(err(`${at}.pickIntent`, `ответа «${t.pickIntent}» в ходе нет`))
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
        if (target.length && (f === 'nearPrompt' || (f === 'react' && it.retry)) && revealsTarget(tokenize(l.text), target)) p.push(warn(`${ip}.${f}`, 'реплика собеседника произносит целевую фразу за ученика — он повторит за ней, а не вспомнит; оставь только начало («So you are trying to…?»)'))
      }
      if (it.transfer && (it.fillers ?? []).length) { transferTurns++; if ((it.fillers ?? []).some(x => (t.visual?.items ?? []).includes(x))) transferShown++ }
      if (it.target) { targetIntents++; if (!it.ideal) p.push(warn(ip, 'у целевого интента нет ideal — не будет «почти» и автоподсказок')) }
      if (it.transfer) hasTransfer = true
      if (it.target || it.transfer) said.push(tokenize(`${it.ideal ?? ''} ${srcs.map(x => String(x).replace(/[()|?*]/g, ' ')).join(' ')}`))
      if (parts && !it.retry && it.hint !== false && !it.ru) p.push(warn(ip, 'у ответа нет перевода (ru) — вариант слева от собеседника будет без перевода'))
      for (const n of nextIds({ next: it.next })) if (!idSet.has(n)) p.push(err(`${ip}.next`, `хода «${n}» нет`))
    })
    for (const n of nextIds({ next: t.next })) if (!idSet.has(n)) p.push(err(`${at}.next`, `хода «${n}» нет`))
  })
  if (!targetIntents && !parts) p.push(err('turns', 'ни один интент не помечен target — целевую фразу негде сказать'))
  for (const part of parts ? d.target.parts : []) { const w = tokenize(part); if (!said.some(tokens => containsSeq(tokens, w))) p.push(err('target.parts', `часть фразы «${part}» не звучит ни в одном ответе с пометкой target / transfer`)) }
  if (!hasTransfer && !parts) p.push(warn('turns', 'нет хода-переноса (transfer): без него фраза остаётся заученной'))
  if (transferTurns && !transferShown) p.push(warn('turns', 'слова для переноса нигде не показаны картинками хода (visual.items): ученик может их не знать и уйдёт в подсказки на главном ходу'))
  const loose = target.length && !parts ? looseWords(d, target) : []
  if (loose.length) p.push(warn('target.phrase', `слова целевой фразы нигде не звучат отдельно от неё: ${loose.join(', ')} — дайте их собеседнику или в ответ другого хода`))
  if (idSet.has(d.start) && targetIntents && !parts) {
    if (canSkip(d, 'target')) p.push(warn('turns', 'до конца можно дойти, ни разу не сказав целевую фразу: на каком-то пути её можно обойти'))
    if (hasTransfer && canSkip(d, 'transfer')) p.push(warn('turns', 'до конца можно дойти, минуя перенос: на каком-то пути рамку фразы можно не сказать'))
  }
  if (idSet.has(d.start)) {
    const seen = reachable(d)
    for (const t of d.turns) if (!seen.has(t.id)) p.push(warn(`turns.${t.id}`, `ход «${t.id}» недостижим из старта`))
  }
  const have = new Set(corpus)
  for (const w of d.target?.words ?? []) {
    if (!tokenize(w).every(x => have.has(x))) p.push(warn('target.words', `слово модуля «${w}» не встречается в диалоге`))
  }
  if (d.gloss) { const miss = missingGloss(d); if (miss.length) p.push(warn('gloss', `в словарике нет перевода слов собеседника: ${miss.slice(0, 12).join(', ')}${miss.length > 12 ? '…' : ''}`)) } // словарик начат — должен покрывать все слова Мии (перевод по тапу)
  if (d.revisit) { // второе содержание сцены (визит через два дня): проверяется как самостоятельный диалог с той же целевой фразой; покрытие слов модуля с него не спрашиваем
    const { revisit, ...base } = d
    const sub = { ...base, intro: undefined, gloss: undefined, start: revisit.start ?? revisit.turns?.[0]?.id, turns: revisit.turns, target: { ...(d.target ?? {}), words: [] } }
    for (const x of validateScene(sub)) p.push({ ...x, path: `revisit.${x.path}`, text: `второй визит: ${x.text}` })
  }
  for (const [path, list] of [['intro', d.intro], ['revisit.intro', d.revisit?.intro]]) for (const m of Array.isArray(list) ? list : []) { // свои кружки автора
    const n = m?.kind === 'circle' ? circleText(m.lines).length : 0
    if (n > MAX_CIRCLE_CHARS) p.push(warn(path, `кружок слишком длинный (${n} знаков из ${MAX_CIRCLE_CHARS}): он озвучивается одним файлом — сократите`))
  }
  return p
}
