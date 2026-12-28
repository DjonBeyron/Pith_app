// Из чего состоит финал-диалог целиком — для холста финала (finalNodes.js превращает это в ноды доски). Здесь только содержание, без координат:
//  • чат с Питом ДО кафе (те же сообщения, что увидит ученик: introMessages), кнопка перехода в кафе, мини-чат Пита в сцене;
//  • ходы сцены по порядку с логическими номерами и СОБЫТИЯ каждого хода — что на самом деле скажут Мия и Пит, если ученик молчит, не понят, почти прав или зовёт Пита
//    (та же лестница, что у режиссёра dialogDirector.js: rephrase → reprompt → Мия выбирает сама / варианты → образец Пита);
//  • чат с Питом ПОСЛЕ кафе: шаги разбора и их варианты по статистике (outroMessages). Чистые функции, без React.
import { asList, linesOf } from '../engine/dialogLines.js'
import { isGoalTurn, FALLBACK_LINES } from '../engine/dialogDirector.js'
import { isParts } from '../engine/dialogParts.js'
import { ruOfDefault } from '../dialogDefaults.js'
import { introMessages, goLabel, outroText } from '../ui/dialogChatText.js'
import { visitDialog } from '../revisit/dialogRevisit.js'

/** Часть диалога для визита: 1 — первый сценарий (dialog.turns), 2 — второй (dialog.revisit) */
export function visitPart(dialog, visit = 1) {
  if (visit === 2) return { start: dialog?.revisit?.start ?? dialog?.revisit?.turns?.[0]?.id ?? null, turns: dialog?.revisit?.turns ?? [], brief: dialog?.revisit?.brief?.ru ?? '' }
  return { start: dialog?.start ?? null, turns: dialog?.turns ?? [], brief: dialog?.scene?.brief?.ru ?? '' }
}

/** Куда ведёт правило next: список id ходов и 'end' (правила со счётчиком раскрываются во все свои goto) */
export function targetsOf(rule) {
  const flat = n => asList(n).flatMap(r => { const g = typeof r === 'object' && r ? r.goto : r; return Array.isArray(g) ? flat(g) : [g == null ? 'end' : g] }) // goto — id или вложенный список правил
  const list = flat(rule)
  return list.length ? [...new Set(list)] : ['end']
}

/** Шаблон ответа простыми словами: необязательные слова убраны, из «a|b» взято первое — «(a)? (large|big) (one)?» → «large» */
export { plainAnswer } from '../engine/dialogNudge.js'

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
  const mia = (ev, when, line, then, field, extra = {}) => ({ ev, who: 'mia', when, text: line?.text ?? '', ru: line?.ru ?? '', then, field, ...extra })
  // Обязательный ход (must): Мия не выбирает сама и не идёт дальше — переспрашивает по очереди, пока не прозвучит ведущий ответ. Других событий у него нет (v3.3.502: холст показывает то, что реально происходит)
  if (turn.must) return [
    mia('reprompt', 'Молчит или ответ не понят (1-й, 3-й… раз)', firstLine(turn.reprompt) ?? firstLine(turn.ask), 'остаётся в ходе: ждёт ответ', 'reprompt', { own: linesOf(turn.reprompt).length > 0 }),
    mia('rephrase', 'Молчит или ответ не понят (2-й, 4-й… раз)', firstLine(turn.rephrase) ?? firstLine(turn.reprompt) ?? firstLine(turn.ask), 'остаётся в ходе: ждёт ответ', 'rephrase', { own: linesOf(turn.rephrase).length > 0 }),
  ]
  const goal = isGoalTurn(turn) && !isParts(dialog) // режим частей: и на ходе с целью Мия после второго непонятного ответа выбирает сама (pick), образца и «почти верно» нет
  const moving = (turn.intents ?? []).filter(i => !i.retry)
  const picked = moving.find(i => i.id === turn.pickIntent) ?? moving.find(i => i.target) ?? moving[0]
  const near = (turn.intents ?? []).find(i => i.nearPrompt || i.nearRecast) ?? (goal ? (turn.intents ?? []).find(i => i.target || i.transfer) : null)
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
    out.push(mia('giveUp', 'Не вышло, 3-й раз', firstLine(turn.giveUp, FALLBACK_LINES.giveup), 'сцена идёт дальше', 'giveUp', { own: linesOf(turn.giveUp).length > 0 }))
  }
  return out
}

/** Сообщения, которые плеер первого визита ставит САМ и к своему вступлению автора (dialogChatText.js: withRules, вопрос о репетиции): задание, билет, «порепетируем…» */
const AUTO_IDS = ['rulesStars', 'ticket', 'ask']

/** Чат с Питом до кафе для визита: сообщения как у ученика ([{ id, kind: 'text'|'voice'|'circle'|'rules', text?, lines?, auto? }]), подпись кнопки. own — сообщения заданы автором.
 *  auto — сообщение ставит плеер: в dialog.intro его писать нельзя (иначе при игре оно встанет второй раз). На втором визите плеер к своему вступлению ничего не добавляет — авто там нет */
export function chatBefore(dialog, visit = 1) {
  const view = visit === 2 ? visitDialog(dialog, 2) ?? { ...dialog, visit: 2 } : dialog
  const own = visit === 2 ? (dialog?.revisit?.intro ?? []).length > 0 : (dialog?.intro ?? []).length > 0
  return { messages: introMessages(view).map(m => (visit !== 2 && AUTO_IDS.includes(m.id) ? { ...m, auto: true } : m)), own, go: goLabel(dialog) }
}

/** Шаги разбора Пита после кафе: у каждого шага варианты по статистике — { key (ключ dialog.outro), when (когда звучит), text, own }. voice — шаг звучит голосовым */
export function chatAfter(dialog) {
  const v = (key, when) => ({ key, when, text: outroText(dialog, key), own: !!String(dialog?.outro?.[key] ?? '').trim() })
  return [
    { id: 'back', title: 'Возврат в чат (голосовое Пита)', variants: [v('back', 'всегда')] },
    ...(dialog?.wish?.intents?.length ? [{ id: 'wish', title: 'Что принёс ученик (просьба Пита)', variants: [v('wishDone', 'просьба исполнена'), v('wishMissed', 'принесли не то: грустит, но хвалит'), v('wishChosen', 'часть просьбы выбрала Мия ({что} — что именно)')] }] : []),
    { id: 'reward', title: 'Награда', variants: [{ key: null, when: 'всегда', text: '«Картинка»-итог от Пита: звёзды, что сказано, части фразы, подсказки, +XP и золотой билет 🎟 (собирается из статистики)', own: false }] },
    { id: 'closing', title: 'Кружок в конце: заключение и прощание', voice: true, variants: [v('clean', 'без подсказок'), v('helped', 'с подсказками'), v('assisted', 'был образец целиком'), v('unsaid', 'часть ответов выбрала Мия'), v('bye', 'всегда, второй репликой')] },
  ]
}
