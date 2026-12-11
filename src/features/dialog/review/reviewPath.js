// «Разбор» финала: путь сцены по выбору владельца. Сцену проигрывает настоящий движок (dialogDirector): на каждом ходе владелец выбирает вариант ответа ученика,
// движок отвечает за Мию (реакция, возврат «Why not?», переспрос на молчание/непонятное), и лента ниже перестраивается. Чистые функции, без React.
import { beginDialog, hear, turnOf } from '../engine/dialogDirector.js'
import { asList } from '../engine/dialogLines.js'
import { toneOf, plainAnswer } from '../canvas/finalParts.js'

export const SILENCE_KEY = 'silence'
export const BLAH_KEY = 'blah'

/** Что услышит движок: нижний регистр, без пунктуации (апостроф остаётся) */
export const heardOf = text => String(text ?? '').toLowerCase().replace(/[^\p{L}\p{N}'\s]/gu, ' ').replace(/\s+/g, ' ').trim()

const sampleOf = it => it.ideal ?? (plainAnswer(asList(it.say)[0]) || String(asList(it.say)[0] ?? ''))

/** Варианты ответа ученика на ходе: образец и формы also[] каждого интента, затем «молчит» и «непонятно» */
export function optionsOf(turn) {
  const out = []
  for (const it of turn?.intents ?? []) {
    const forms = [sampleOf(it), ...asList(it.also)].map(x => String(x ?? '').trim()).filter(Boolean)
    forms.forEach((text, n) => out.push({ key: n ? `${it.id}#${n}` : it.id, text, heard: heardOf(text), intentId: it.id, tone: toneOf(it) }))
  }
  out.push({ key: SILENCE_KEY, text: '(молчит)', heard: '', intentId: null, tone: 'gray' }, { key: BLAH_KEY, text: '(непонятно)', heard: 'blah blah', intentId: null, tone: 'gray' })
  return out
}

const npcLines = say => (say ?? []).filter(l => l.who !== 'coach')

/** Выбор владельца: шаг i → ключ варианта. Выбор на шаге i сбрасывает выборы после него (ветка перестроилась) */
export const pickChoice = (choices, i, key) => {
  const next = {}
  for (const [k, v] of Object.entries(choices ?? {})) if (Number(k) < i) next[k] = v
  next[i] = key
  return next
}

/**
 * Путь сцены. choices — { [шаг]: key } или массив. Возвращает { steps, tail, end }:
 * step = { turnId, mia (реплики Мии перед ответом), options, chosen }, tail — реплики Мии после последнего ответа, end — 'done' (сцена закончилась) | 'max' (упёрлись в предел шагов).
 * Где выбора нет — первый вариант, после которого сцена уходит с хода (или кончается), а если такого нет — первый вариант.
 */
export function buildPath(dialog, choices = {}, { max = 40 } = {}) {
  const steps = []
  if (!turnOf(dialog, dialog?.start)) return { steps, tail: [], end: 'done' }
  let { state, say } = beginDialog(dialog)
  let mia = npcLines(say)
  while (!state.done && steps.length < max) {
    const turn = turnOf(dialog, state.turnId)
    if (!turn) break
    const options = optionsOf(turn)
    const runs = new Map()
    const run = o => { if (!runs.has(o.key)) runs.set(o.key, hear(state, dialog, o.heard)); return runs.get(o.key) }
    const asked = options.find(o => o.key === choices?.[steps.length])
    const leaves = o => { const r = run(o); return r.done || r.state.turnId !== state.turnId }
    const opt = asked ?? options.find(leaves) ?? options[0]
    steps.push({ turnId: turn.id, mia, options, chosen: opt.key })
    const r = run(opt)
    state = r.state
    mia = npcLines(r.say)
  }
  return { steps, tail: mia, end: state.done ? 'done' : 'max' }
}

/** Диалог для визита: 1 — как есть, 2 — второй сценарий (нет ходов — null) */
export function visitAsDialog(dialog, part) {
  return part?.turns?.length ? { ...dialog, start: part.start, turns: part.turns } : null
}
