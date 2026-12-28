// «Режиссёр» финала-диалога: что говорит Мия (NPC) и Пит (коуч «на созвоне») в ответ на сказанное. Автор рисует только ГЛАВНУЮ линию ходов; боковые
// реплики, переспросы, подсказки и возвраты к нужной реплике делает режиссёр — провода «назад» рисовать не нужно.
// Лестница при непонятном ответе зависит от хода (v3.3.428, по исследованиям — PLAN_PIT_DIALOG.md, разбор 2026-12-03):
//  • ход с целью (целевая фраза или перенос): переспрос → варианты → образец от Пита (тратит огонёк) и ход дальше;
//  • «почти верно» на целевой фразе: сначала ПОБУЖДЕНИЕ без готового ответа (nearPrompt: «Sorry, you are trying to…?»), пересказ с верной формой (nearRecast) — вторым;
//  • обычный ход (заказ, размер, напиток): переспрос → Мия САМА выбирает и идёт дальше (softpick) — осмысленный, но непредусмотренный ответ не превращается в допрос, огонёк не тратится.
// «Режим частей» (dialog.target.parts, dialogParts.js): опоры (варианты ответа) появляются после заминки, молчания или тапа по Питу (владелец 2026-12-09: сначала ученик пробует сам); непонятный ответ — Мия угадывает и уточняет («Large, right?» → yes), на «no» называет варианты, дальше решает сама.
// Состояние — обычный JSON (хранится в плеере/можно сохранить); каждая операция возвращает НОВОЕ состояние.
// Чистые функции, без React.
import { judgeTurn } from './dialogJudge.js'
import { tokenize } from '../../../shared/lib/speech/speechMatch.js'
import { requestHelp, lightsInfo, turnTarget, MAX_LEVEL } from './dialogHints.js'
import { pickLine } from './dialogLines.js'
import { nudgeOptions } from './dialogNudge.js'
import { starsInfo } from './dialogStars.js'
import { isParts, guessIntent, confirmLines } from './dialogParts.js'

export const MAX_ATTEMPTS = 3 // неудач подряд в ходе, после которых Пит даёт образец и диалог идёт дальше

/** Реплики Мии по умолчанию (когда автор не задал свои): реакции на боковые ответы, «не расслышала», «идём дальше». Их тоже надо озвучить (dialogVoice.js) */
export const SIDE_REACT = { yes: 'Great!', no: 'No problem.', unsure: 'Take your time.', thanks: 'You are welcome!' }
export const FALLBACK_LINES = { reprompt: 'Sorry, I did not catch that.', giveup: 'No worries, let us move on.', nearPrompt: 'Almost! Can you say that again?', softpick: 'Okay, let me choose for you.', again: 'You said that! Another reason?' }
export const HEARD_MAX = 60 // сколько знаков услышанного (непонятого) ответа пишем в журнал для автора
/** Ход с целью: в нём звучит целевая фраза модуля или её перенос */
export const isGoalTurn = turn => (turn?.intents ?? []).some(i => i.target || i.transfer)
const clone = s => JSON.parse(JSON.stringify(s))
const normNext = n => (n == null || n === 'end' ? null : n)

export const turnOf = (dialog, id) => dialog.turns.find(t => t.id === id) ?? null

export function createDialogState(dialog, { seed = 0 } = {}) {
  return { turnId: dialog.start, seed, attempts: {}, rephrased: {}, helpLevel: {}, nudged: {}, confirm: null, lights: [], counters: {}, memory: {}, assisted: [], soft: [], targetHits: [], omitted: [], log: [], done: false }
}

/** Куда идём: строка, «end»/пусто — конец, или список правил [{ if: { counter, gte }, goto }, { goto }] */
export function resolveNext(rule, s) {
  if (!Array.isArray(rule)) return normNext(rule)
  for (const r of rule) {
    if (!r.if || (s.counters[r.if.counter] ?? 0) >= (r.if.gte ?? 1)) return resolveNext(r.goto, s) // goto может быть вложенным списком правил («колу предлагали → дальше по тому, покупали ли что-то»)
  }
  return null
}

function speak(s, out, who, kind, list, key) {
  const p = pickLine(list, key, s.memory, s.seed)
  s.memory = p.memory
  if (p.line) out.push({ who, kind, ...p.line })
  return !!p.line
}

const askTurn = (s, out, turn, kind = 'ask') => speak(s, out, 'npc', kind, kind === 'ask' ? turn.ask : turn.rephrase?.length ? turn.rephrase : turn.ask, `${turn.id}:${kind}`)

/** Войти в ход (или закончить диалог) и сказать его вопрос */
function enter(s, out, dialog, nextId) {
  const turn = nextId ? turnOf(dialog, nextId) : null
  if (!turn) { s.done = true; return }
  s.turnId = turn.id
  s.attempts[turn.id] = 0
  s.rephrased[turn.id] = false
  askTurn(s, out, turn)
}

/** Начало диалога: состояние + первая реплика Мии */
export function beginDialog(dialog, opts) {
  const state = createDialogState(dialog, opts)
  const out = []
  askTurn(state, out, turnOf(dialog, state.turnId))
  return { state, say: out }
}

/** «Ещё раз» — бесплатно переслушать вопрос хода МЕДЛЕННО (это слух, не помощь) */
export function repeatAsk(state, dialog) {
  const s = clone(state)
  const out = []
  askTurn(s, out, turnOf(dialog, s.turnId), 'repeat')
  for (const l of out) if (l.who === 'npc') l.slow = true // попросили повторить — Мия говорит медленнее, как живой человек (DialogMia: темп REPEAT_RATE)
  return { state: s, say: out }
}

function exitIntent(turn) {
  return (turn.intents ?? []).find(i => i.target) ?? (turn.intents ?? []).find(i => !i.retry)
}

/** Подсказка ступени задана автором как ТЕКСТ (turn.hintKinds[level-1] === 'text'): в мини-чате она только пишется, голосом не звучит */
const silentHint = (turn, level) => (turn.hintKinds?.[level - 1] === 'text' ? { silent: true } : {})

/** Образец от Пита после неудач и переход дальше. Есть целевая фраза — Пит произносит её (тратит огонёк); нет — Мия мягко идёт дальше */
function giveModel(s, out, dialog, turn) {
  if (turnTarget(turn)) {
    s.helpLevel[turn.id] = MAX_LEVEL - 1
    const h = requestHelp(s, turn, s.seed, dialog.pit?.tease)
    out.push({ who: 'coach', kind: 'tease', ...h.lead }, { who: 'coach', kind: 'model', text: h.chunk, level: h.level, ...silentHint(turn, h.level) })
  } else {
    speak(s, out, 'npc', 'giveup', turn.giveUp ?? FALLBACK_LINES.giveup, `${turn.id}:giveup`)
  }
  s.assisted.push({ turn: turn.id, forced: true })
  enter(s, out, dialog, resolveNext(exitIntent(turn)?.next ?? turn.next, s))
}

/** Какая подстановка (intent.fillers) прозвучала в ответе: «no thanks i'm trying to save money» → 'save money'; не нашлась — null */
export const fillerOf = (it, heard) => { const t = ` ${tokenize(heard).join(' ')} `; return (it.fillers ?? []).find(f => t.includes(` ${tokenize(f).join(' ')} `)) ?? null }

const got = (s, it) => { if (it?.id) (s.got ??= []).push(it.id) } // принятый ответ (сказан, угадан Мией или выбран ею): по ним Пит после сцены видит, исполнена ли его просьба (dialog.wish)
function onIntent(s, out, dialog, turn, j) {
  const it = j.intent
  if (it.fresh) { // ответ «каждый раз новое» (владелец 2026-12-11: настойчивая Мия не принимает одну причину дважды): повтор — «You said that!», остаёмся в ходе
    const f = fillerOf(it, j.heard)
    if (f && (s.said ??= []).includes(f)) { return void speak(s, out, 'npc', 'echo', dialog.side?.again ?? FALLBACK_LINES.again, 'side:again') }
    if (f) s.said.push(f)
  }
  if (it.retry) { return void speak(s, out, 'npc', 'echo', it.react, `${turn.id}:${it.id}:echo`) } // остаёмся в ходе: мягко ведём к цели
  for (const c of [it.counter].flat().filter(Boolean)) s.counters[c] = (s.counters[c] ?? 0) + 1 // счётчик или список счётчиков
  got(s, it)
  if (s.nudged?.[turn.id] || s.helpLevel[turn.id]) (s.sampled ??= []).push(turn.id) // ответ «по образцу»: пилюли хода были на экране (третья звезда, dialogStars.js)
  const omitted = j.articleOmitted ?? []
  if (omitted.length) s.omitted.push({ turn: turn.id, words: omitted })
  if (it.target || it.transfer) s.targetHits.push({ turn: turn.id, role: it.transfer ? 'transfer' : 'target', help: s.helpLevel[turn.id] ?? 0 })
  const recast = omitted.length > 0 && it.recast
  speak(s, out, 'npc', recast ? 'recast' : 'react', recast ? it.recast : it.react, `${turn.id}:${it.id}:react`)
  enter(s, out, dialog, resolveNext(it.next ?? turn.next, s))
}

/** Обычный ход, второй непонятный ответ: Мия сама выбирает (turn.pickIntent или первый обычный ответ) и идёт дальше — без огонька и без образца */
function softPick(s, out, dialog, turn, guess = null) {
  const it = guess ?? (turn.intents ?? []).find(i => i.id === turn.pickIntent) ?? exitIntent(turn)
  if (!guess || guess.id === turn.pickIntent || !guess.react) speak(s, out, 'npc', 'softpick', turn.pick ?? FALLBACK_LINES.softpick, `${turn.id}:softpick`) // «Okay. Large.» автора — про ответ по умолчанию; угадан другой — хватит его реакции
  if (it?.react) speak(s, out, 'npc', 'react', it.react, `${turn.id}:${it.id}:react`)
  ;(s.soft ??= []).push(turn.id); got(s, it)
  enter(s, out, dialog, resolveNext(it?.next ?? turn.next, s))
}

/** Режим частей: первый непонятный ответ — Мия угадывает и уточняет; дальше — решает сама и идёт вперёд (тупиков и допроса нет) */
function confirmStep(s, out, dialog, turn, heard) {
  const n = (s.attempts[turn.id] = (s.attempts[turn.id] ?? 0) + 1)
  const prev = s.confirm?.turn === turn.id ? (turn.intents ?? []).find(i => i.id === s.confirm.intent) : null
  const it = prev ?? guessIntent(turn, heard)
  if (n === 1 && it) { s.confirm = { turn: turn.id, intent: it.id }; return void speak(s, out, 'npc', 'confirm', confirmLines(it), `${turn.id}:${it.id}:confirm`) }
  s.confirm = null
  softPick(s, out, dialog, turn, it)
}

/** Режим частей: ответ на уточнение Мии. yes — угаданный ответ принят (сцена идёт дальше, но слово ученик не сказал — звезда за него не горит); no — Мия называет варианты */
function onConfirmReply(s, out, dialog, turn, j) {
  const it = (turn.intents ?? []).find(i => i.id === s.confirm.intent)
  if (j.side === 'yes' && it) {
    s.confirm = null
    ;(s.soft ??= []).push(turn.id); got(s, it)
    speak(s, out, 'npc', 'react', it.react, `${turn.id}:${it.id}:react`)
    return enter(s, out, dialog, resolveNext(it.next ?? turn.next, s))
  }
  s.confirm = null // «no»: остаёмся в ходе, Мия называет варианты; следующий непонятный ответ — она решит сама
  speak(s, out, 'npc', 'reprompt', turn.reprompt ?? turn.rephrase ?? turn.ask, `${turn.id}:reprompt`)
}

/** Обязательный ход (turn.must — владелец 2026-12-10: «чтобы было невозможно пройти без I'm trying»): дальше ведёт только сказанный ответ хода. Мия не угадывает, не выбирает сама
 *  и не идёт дальше — переспрашивает (reprompt и rephrase по очереди); опоры с ответом целиком появляются после молчания (idleNudge) */
function mustStep(s, out, turn) {
  const n = (s.attempts[turn.id] = (s.attempts[turn.id] ?? 0) + 1)
  const odd = n % 2 === 1
  speak(s, out, 'npc', odd ? 'reprompt' : 'rephrase', (odd ? turn.reprompt : turn.rephrase) ?? turn.reprompt ?? turn.rephrase ?? turn.ask, `${turn.id}:${odd ? 'reprompt' : 'rephrase'}`)
}

function onFail(s, out, dialog, turn, nearIntent, heard = '') {
  if (turn.must) return mustStep(s, out, turn)
  if (isParts(dialog)) return confirmStep(s, out, dialog, turn, heard)
  const n = (s.attempts[turn.id] = (s.attempts[turn.id] ?? 0) + 1)
  if (!isGoalTurn(turn)) {
    if (n === 1) return void speak(s, out, 'npc', 'reprompt', turn.reprompt ?? FALLBACK_LINES.reprompt, `${turn.id}:reprompt`)
    return softPick(s, out, dialog, turn)
  }
  if (n >= MAX_ATTEMPTS) return giveModel(s, out, dialog, turn)
  if (nearIntent) { // почти верная форма: побуждение (ученик исправляется сам) → пересказ с верной формой
    if (n === 1) return void speak(s, out, 'npc', 'prompt', nearIntent.nearPrompt ?? FALLBACK_LINES.nearPrompt, `${turn.id}:nearprompt`)
    return void speak(s, out, 'npc', 'recast', nearIntent.nearRecast ?? turn.choices ?? turn.reprompt ?? turn.ask, `${turn.id}:nearrecast`)
  }
  if (n === 1) return void speak(s, out, 'npc', 'reprompt', turn.reprompt ?? FALLBACK_LINES.reprompt, `${turn.id}:reprompt`)
  return void speak(s, out, 'npc', 'choices', turn.choices ?? turn.reprompt ?? turn.ask, `${turn.id}:choices`)
}

/** Ученик помощи просит словом («Pit help») или кнопкой — одно и то же */
function help(s, out, turn, dialog) {
  const h = requestHelp(s, turn, s.seed, dialog?.pit?.tease)
  out.push({ who: 'coach', kind: 'tease', ...h.lead })
  if (h.chunk) out.push({ who: 'coach', kind: 'hint', text: h.chunk, level: h.level, ...silentHint(turn, h.level) })
  else speak(s, out, 'npc', 'choices', turn.choices ?? turn.ask, `${turn.id}:choices`) // хода без целевой фразы: помощь — варианты ответа
  if (h.level === MAX_LEVEL && !s.assisted.some(a => a.turn === turn.id)) s.assisted.push({ turn: turn.id, forced: false })
  return h
}

/** Ученик молчит (таймер экрана; сказанное — в том числе мимо ответа — подсказок не зовёт, владелец 2026-12-25): над микрофоном появляются варианты ответа (dialogNudge.js, экран читает state.nudged) — бесплатно, огонёк не тратится, Пит не зовётся.
 *  На ходе с целевой фразой вариант — её начало, это первая ступень подсказки: «Пит, помоги» после неё даёт сразу вторую */
function nudge(s, turn) {
  s.nudged ??= {}
  if (s.done || s.turnId !== turn.id || s.nudged[turn.id] || !nudgeOptions(turn)) return 
  s.nudged[turn.id] = true
  if (turnTarget(turn) && isGoalTurn(turn)) s.helpLevel[turn.id] = Math.max(1, s.helpLevel[turn.id] ?? 0)
}

/**
 * Реакция на сказанное. heard — текст распознавания («» — тишина).
 * @returns {{ state, say: object[], done: boolean, judge: object, help?: object }}
 */
export function hear(state, dialog, heard) {
  const s = clone(state)
  const out = []
  if (s.done) return { state: s, say: out, done: true, judge: { kind: 'none', heard: '' } }
  const turn = turnOf(dialog, s.turnId)
  const j = judgeTurn(turn, heard)
  s.log.push({ turn: turn.id, kind: j.kind, intent: j.intent?.id ?? j.side ?? null, ...(j.kind === 'none' || j.kind === 'near' ? { heard: String(heard ?? '').slice(0, HEARD_MAX) } : {}) }) // непонятый ответ — текстом: по нему автор расширяет допустимые ответы
  let h
  const asked = s.confirm?.turn === turn.id // Мия ждёт ответа на своё уточнение
  if (j.kind === 'intent') { s.confirm = null; onIntent(s, out, dialog, turn, j) }
  else if (asked && j.kind === 'side' && (j.side === 'yes' || j.side === 'no')) onConfirmReply(s, out, dialog, turn, j)
  else if (j.kind === 'near') onFail(s, out, dialog, turn, j.intent, heard)
  else if (j.kind === 'side' && j.side === 'help') { h = help(s, out, turn, dialog); nudge(s, turn) } // реплики Пита сцена не показывает (DialogScreen): помощь, сказанная словом, видна пилюлями — иначе ученик платил за подсказку, которой не видел
  else if (j.kind === 'side') {
    if (j.side === 'repeat') { const from = out.length; speak(s, out, 'npc', 'repeat', turn.ask, `${turn.id}:repeat`); for (const l of out.slice(from)) if (l.who === 'npc') l.slow = true } // «Sorry? / Again, please / Slowly, please» — тот же вопрос медленнее, как живой человек (бесплатно)
    else { speak(s, out, 'npc', 'side', dialog.side?.[j.side] ?? SIDE_REACT[j.side], `side:${j.side}`); askTurn(s, out, turn, 'rephrase') } // вернуть к вопросу хода другими словами — бесплатно
  } else if (j.kind === 'silence' && !s.rephrased[turn.id]) {
    s.rephrased[turn.id] = true
    askTurn(s, out, turn, 'rephrase') // пауза: Мия переформулирует вопрос проще — это не помощь, огонёк не тратится
  } else onFail(s, out, dialog, turn, null, heard)
  if (j.kind === 'silence') nudge(s, turn) // подсказки сразу — только на молчание; сказанное мимо ждёт отсчёта тишины (idleNudge)
  return { state: s, say: out, done: s.done, judge: j, ...(h ? { help: h } : {}) }
}

/** Ученик молчит (таймер экрана, отсчёт заново после каждой его речи): варианты ответа — без реплики Мии и без штрафа */
export function idleNudge(state, dialog) {
  const s = clone(state)
  if (!s.done) nudge(s, turnOf(dialog, s.turnId))
  return { state: s, say: [] }
}

/** Кнопка «Пит, помоги» */
export function askHelp(state, dialog) {
  const s = clone(state)
  const out = []
  const turn = turnOf(dialog, s.turnId)
  const h = help(s, out, turn, dialog)
  s.log.push({ turn: turn.id, kind: 'help', intent: null })
  return { state: s, say: out, done: s.done, help: h }
}

/** Итог после сцены для разбора Пита в чате: огоньки, самостоятельность целевых ходов и ОДНО замечание (по замерам, не по ощущениям) */
export function summarize(state, dialog = null) {
  const words = state.omitted.flatMap(o => o.words)
  const note = words.length ? { kind: 'article', word: words[0], count: words.length } : state.assisted.length ? { kind: 'assisted', turn: state.assisted[0].turn } : null
  return { lights: lightsInfo(state), stars: starsInfo(state, dialog), targetHits: state.targetHits, assisted: state.assisted, soft: state.soft ?? [], omitted: state.omitted, got: state.got ?? [], note }
}
