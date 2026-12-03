// Из чего состоит финал-диалог целиком — для холста финала (finalNodes.js превращает это в ноды доски). Здесь только содержание, без координат:
//  • чат с Питом ДО кафе (те же сообщения, что увидит ученик: introMessages), кнопка перехода в кафе, мини-чат Пита в сцене;
//  • ходы сцены по порядку с логическими номерами и СОБЫТИЯ каждого хода — что на самом деле скажут Мия и Пит, если ученик молчит, не понят, почти прав или зовёт Пита
//    (та же лестница, что у режиссёра dialogDirector.js: rephrase → reprompt → Мия выбирает сама / варианты → образец Пита);
//  • чат с Питом ПОСЛЕ кафе: шаги разбора и их варианты по статистике (outroMessages). Чистые функции, без React.
import { asList, linesOf } from '../engine/dialogLines.js'
import { hintChunk, MAX_LEVEL, teaseOf, turnTarget } from '../engine/dialogHints.js'
import { isGoalTurn, FALLBACK_LINES } from '../engine/dialogDirector.js'
import { ruOfDefault, pitHello } from '../dialogDefaults.js'
import { introMessages, goLabel, outroText } from '../ui/dialogChatText.js'
import { visitDialog } from '../revisit/dialogRevisit.js'

/** Часть диалога для визита: 1 — первый сценарий (dialog.turns), 2 — второй (dialog.revisit) */
export function visitPart(dialog, visit = 1) {
  if (visit === 2) return { start: dialog?.revisit?.start ?? dialog?.revisit?.turns?.[0]?.id ?? null, turns: dialog?.revisit?.turns ?? [], brief: dialog?.revisit?.brief?.ru ?? '' }
  return { start: dialog?.start ?? null, turns: dialog?.turns ?? [], brief: dialog?.scene?.brief?.ru ?? '' }
}

/** Куда ведёт правило next: список id ходов и 'end' (правила со счётчиком раскрываются во все свои goto) */
export function targetsOf(rule) {
  const list = asList(rule).map(r => (typeof r === 'object' && r ? r.goto : r)).map(g => (g == null ? 'end' : g))
  return list.length ? [...new Set(list)] : ['end']
}

/** Шаблон ответа простыми словами: необязательные слова убраны, из «a|b» взято первое — «(a)? (large|big) (one)?» → «large» */
export const plainAnswer = say => String(say ?? '').replace(/\([^()]*\)\?/g, ' ').replace(/\(([^()|]*)\|[^()]*\)/g, '$1').replace(/[()]/g, '').replace(/\s+/g, ' ').trim()

export const toneOf = intent => (intent.target ? 'gold' : intent.transfer ? 'violet' : intent.retry ? 'yellow' : 'green')

/** Порядок ходов: глубина хода от старта (самый длинный путь — ход встаёт правее всех, кто в него ведёт) и логический номер. Недостижимые — в конце, с пометкой lost */
export function orderTurns(part) {
  const byId = new Map(part.turns.map(t => [t.id, t]))
  const kids = t => ((t.intents ?? []).some(i => !i.retry) ? t.intents.filter(i => !i.retry).flatMap(i => targetsOf(i.next ?? t.next)) : targetsOf(t.next)).map(id => byId.get(id)).filter(Boolean)
  const level = new Map()
  const found = []
  const walk = (t, depth, path) => {
    if (path.includes(t)) return // петля: назад не углубляемся
    if (!found.includes(t)) found.push(t)
    if ((level.get(t) ?? -1) >= depth) return
    level.set(t, depth)
    for (const k of kids(t)) walk(k, depth + 1, [...path, t])
  }
  const start = byId.get(part.start)
  if (start) walk(start, 0, [])
  const reached = [...found].sort((a, b) => level.get(a) - level.get(b))
  const last = reached.length ? level.get(reached.at(-1)) + 1 : 0
  const lost = part.turns.filter(t => !found.includes(t))
  return [...reached.map(t => ({ turn: t, lost: false, level: level.get(t) })), ...lost.map(t => ({ turn: t, lost: true, level: last }))].map((o, i) => ({ ...o, num: i + 1 }))
}

const firstLine = (list, fallback) => linesOf(list)[0] ?? (fallback ? { text: fallback, ru: ruOfDefault(fallback) ?? '' } : null)

/**
 * События хода — настоящие реплики, которые прозвучат, если ответ не по сценарию. По одной записи на событие:
 * { ev, who: 'mia'|'pit', when (когда случается), text, ru, then (что дальше), field (какое поле хода/ответа правит), intentId?, pickId?, own (текст задан автором, а не стандартный) }
 */
export function turnEvents(turn, dialog = null) {
  const goal = isGoalTurn(turn)
  const tease = teaseOf(dialog?.pit?.tease)
  const moving = (turn.intents ?? []).filter(i => !i.retry)
  const picked = moving.find(i => i.id === turn.pickIntent) ?? moving.find(i => i.target) ?? moving[0]
  const near = (turn.intents ?? []).find(i => i.nearPrompt || i.nearRecast) ?? (goal ? (turn.intents ?? []).find(i => i.target || i.transfer) : null)
  const mia = (ev, when, line, then, field, extra = {}) => ({ ev, who: 'mia', when, text: line?.text ?? '', ru: line?.ru ?? '', then, field, ...extra })
  const out = [
    mia('rephrase', 'Молчит или говорит «sorry?»', firstLine(turn.rephrase) ?? firstLine(turn.ask), 'ждёт ответ ещё раз, бесплатно', 'rephrase', { own: linesOf(turn.rephrase).length > 0 }),
    mia('reprompt', 'Ответ не понят, 1-й раз', firstLine(turn.reprompt, FALLBACK_LINES.reprompt), 'ждёт ответ ещё раз', 'reprompt', { own: linesOf(turn.reprompt).length > 0 }),
  ]
  if (!goal) out.push(mia('pick', 'Ответ не понят, 2-й раз', firstLine(turn.pick, FALLBACK_LINES.softpick), picked ? `Мия сама выбирает ответ «${picked.id}» и идёт дальше` : 'идёт дальше', 'pick', { own: linesOf(turn.pick).length > 0, pickId: picked?.id ?? null }))
  else {
    if (near) {
      out.push(mia('nearPrompt', 'Почти верно, 1-й раз', firstLine(near.nearPrompt, FALLBACK_LINES.nearPrompt), 'ждёт: ученик поправляется сам', 'nearPrompt', { intentId: near.id, own: linesOf(near.nearPrompt).length > 0 }))
      out.push(mia('nearRecast', 'Почти верно, 2-й раз', firstLine(near.nearRecast) ?? firstLine(turn.choices) ?? firstLine(turn.reprompt) ?? firstLine(turn.ask), 'Мия сама произносит верную форму и ждёт', 'nearRecast', { intentId: near.id, own: linesOf(near.nearRecast).length > 0 }))
    }
    out.push(mia('choices', 'Ответ не понят, 2-й раз', firstLine(turn.choices) ?? firstLine(turn.reprompt) ?? firstLine(turn.ask), 'ждёт ответ ещё раз', 'choices', { own: linesOf(turn.choices).length > 0 }))
    const model = hintChunk(turn, MAX_LEVEL)
    out.push(model
      ? { ev: 'model', who: 'pit', when: 'Не вышло, 3-й раз', text: model, ru: tease[MAX_LEVEL][0], then: 'Пит сам даёт образец в мини-чате (огонёк), сцена идёт дальше', field: 'hints' }
      : mia('giveUp', 'Не вышло, 3-й раз', firstLine(turn.giveUp, FALLBACK_LINES.giveup), 'сцена идёт дальше', 'giveUp', { own: linesOf(turn.giveUp).length > 0 }))
  }
  if (turnTarget(turn)) {
    for (let level = 1; level <= MAX_LEVEL; level++) out.push({ ev: `help${level}`, who: 'pit', when: `Зовёт Пита, ${level}-й раз`, text: hintChunk(turn, level), ru: tease[level][0], then: level === 1 ? 'мини-чат Пита: минус огонёк, Мия ждёт ответ' : 'мини-чат Пита: бесплатно, Мия ждёт ответ', field: 'hints', own: !!turn.hints?.[level - 1] })
  } else out.push({ ev: 'helpPick', who: 'pit', when: 'Зовёт Пита', text: '', ru: tease.pick[0], then: `мини-чат Пита, потом Мия называет варианты: «${(firstLine(turn.choices) ?? firstLine(turn.ask))?.text ?? ''}»`, field: 'choices' })
  return out
}

/** Чат с Питом до кафе для визита: сообщения как у ученика ([{ id, kind: 'text'|'voice'|'circle'|'rules', text?, lines? }]), подпись кнопки, приветствие мини-чата. own — сообщения заданы автором */
export function chatBefore(dialog, visit = 1) {
  const view = visit === 2 ? visitDialog(dialog, 2) ?? { ...dialog, visit: 2 } : dialog
  const own = visit === 2 ? (dialog?.revisit?.intro ?? []).length > 0 : (dialog?.intro ?? []).length > 0
  return { messages: introMessages(view), own, go: goLabel(dialog), hello: pitHello(dialog) }
}

/** Шаги разбора Пита после кафе: у каждого шага варианты по статистике — { key (ключ dialog.outro), when (когда звучит), text, own }. voice — шаг звучит голосовым */
export function chatAfter(dialog) {
  const v = (key, when) => ({ key, when, text: outroText(dialog, key), own: !!String(dialog?.outro?.[key] ?? '').trim() })
  return [
    { id: 'back', title: 'Возврат в чат', variants: [v('back', 'всегда')] },
    { id: 'help', title: 'Про подсказки', variants: [v('helpNone', 'Пита не звали'), v('helpSome', 'Пита звали')] },
    { id: 'quality', title: 'Про неточности', variants: [v('exact', 'всё понято с первого раза'), v('inexact', 'был неточный ответ'), v('unclear', 'Мия не расслышала')] },
    { id: 'skipped', title: 'Про пропуски', variants: [v('skippedNone', 'образец целиком не понадобился'), v('skippedSome', 'Пит дал образец целиком')] },
    { id: 'note', title: 'Замечание', variants: [v('note', 'только если пропускался артикль')] },
    { id: 'goal', title: 'Про фразу', variants: [v('phraseSelf', 'сказана без помощи'), v('phraseHelped', 'сказана с подсказкой'), v('phraseMissed', 'не прозвучала')] },
    { id: 'transfer', title: 'Про перенос', variants: [v('transferSelf', 'сказан без помощи'), v('transferHelped', 'сказан с подсказкой'), v('transferMissed', 'не прозвучал')] },
    { id: 'reward', title: 'Награда', variants: [{ key: null, when: 'всегда', text: '+XP и строка про золотой билет 🎟 (считает сервер)', own: false }] },
    { id: 'closing', title: 'Голосовое заключение', voice: true, variants: [v('clean', 'без подсказок'), v('helped', 'с подсказками'), v('assisted', 'был образец целиком')] },
  ]
}
