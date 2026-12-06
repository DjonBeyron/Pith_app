// «Репетиция заказа» перед финалом-диалогом (владелец 2026-12-06): игра «Встряхни память» на том же конвейере и тех же пилюлях, но материал — СПИСОК (plan.drill): слова, потом готовые ответы, потом фразы.
// Каждый пункт: плашка с ПЕРЕВОДОМ → диктор говорит (пилюли в дорожках кусков) → «твоя очередь» → ученик повторяет; промах — пункт ещё раз (один повтор). Пункт blind — без диктора и без подписей (по переводу).
// Стадии — те же announce / dictor / turn / student, что у репетиции (директор и движок не меняются); у ступени свои тексты дорожек (step.chunks), подписи дорожек — stage.caps.
// Реплик Пита у стадий нет (line: null), вступления и итога тоже: что и зачем — Пит говорит в чате до игры. Чистые функции.
import { orderLanes, normText } from '../player/modules/rotate-phone/wordLaneRecipe.js'
import { planDictor } from '../player/modules/rotate-phone/wordLaneDictor.js'
import { estChunkMs } from '../player/modules/rotate-phone/wordLaneAudio.js'
import { makeLib } from '../player/modules/rotate-phone/wordLaneLib.js'
import { rngFor } from './rehearsalSeed.js'

export const DRILL_PLATE_MS = 1500 // плашка с переводом перед пунктом
export const DRILL_TURN_MS = 1200  // «Теперь твоя очередь»
export const MAX_DRILL = 14

const clean = v => String(v ?? '').trim().slice(0, 80)

/** Сырые пункты → [{ chunks: [1–3 текста], ru, blind }] (до MAX_DRILL); en — куски через «|» */
export function normalizeDrill(raw) {
  if (!Array.isArray(raw)) return []
  return raw.map(it => {
    const chunks = (Array.isArray(it?.chunks) ? it.chunks : String(it?.en ?? '').split('|')).map(clean).filter(Boolean).slice(0, 3)
    return chunks.length ? { chunks, ru: clean(it?.ru), blind: !!it?.blind } : null
  }).filter(Boolean).slice(0, MAX_DRILL)
}

/** Все тексты, которым нужна озвучка в библиотеке слов (каждый кусок — свой файл) */
export function drillTexts(drill) {
  const seen = new Set()
  return drill.flatMap(it => it.chunks).filter(t => { const k = normText(t); if (!k || seen.has(k)) return false; seen.add(k); return true })
}

/** Ключ пункта для итога: его текст целиком («large», «large please») */
export const drillKey = it => normText(it.chunks.join(' '))

/** Куски пункта по дорожкам: одно — по центру, два-три — слева направо */
const lanesOf = chunks => (chunks.length === 1 ? ['', chunks[0], ''] : [chunks[0], chunks[1], chunks[2] ?? ''])

/** → { recipe, stages, chunkMs, chunkCurves, lanes, clipMode } — как buildRehearsalStages */
export function buildDrillStages({ plan, rate = 1 }) {
  const r = rate > 0 ? rate : 1
  const texts = drillTexts(plan.drill)
  const lib = makeLib(texts)
  const rowOf = text => lib(texts.findIndex(t => normText(t) === normText(text)))
  const stages = []
  const push = s => stages.push({ ...s, idx: stages.length })
  plan.drill.forEach((it, i) => {
    const texts3 = lanesOf(it.chunks)
    const parts = texts3.map((t, lane) => (t ? lane : -1)).filter(lane => lane >= 0)
    const ms3 = texts3.map(t => (t ? (rowOf(t)?.ms ?? estChunkMs(t)) / r : 0))
    const words = it.chunks.join(' ').split(/\s+/).length
    const group = (suffix, cond) => {
      const sid = `drill-${i}${suffix}`
      const step = { id: sid, kind: 'student', parts, text: it.chunks.join(' '), labels: [], active: parts, reps: [{ parts }], chunks: texts3, chunkMs: ms3, maxWords: Math.max(2, words) }
      const caps = it.blind ? null : texts3
      push({ type: 'announce', act: 'build', sid: `${sid}-ann`, round: { kind: 'drill', title: it.ru || it.chunks.join(' ') }, ms: DRILL_PLATE_MS, line: null, cond, drill: i })
      if (!it.blind) push({ type: 'dictor', act: 'build', sid: `${sid}-d`, step, plan: planDictor({ step, chunks: texts3, rate, clipMode: () => false, lib: lane => rowOf(texts3[lane]) }), caps, cond, drill: i })
      push({ type: 'turn', act: 'build', sid: `${sid}-t`, step, ms: DRILL_TURN_MS, cond, drill: i })
      push({ type: 'student', act: it.blind ? 'blind' : 'build', sid, step, caps, cond, drill: i })
    }
    group('')
    group('r', { retry: `drill-${i}` }) // промах — пункт ещё раз, один раз
  })
  return { recipe: { chunks: plan.chunks, rounds: [], acts: [], plan }, stages, chunkMs: plan.chunks.map(c => estChunkMs(c) / r), chunkCurves: plan.chunks.map(() => null), lanes: orderLanes(plan.chunks.length, rngFor(plan.seed, 'lanes')), clipMode: () => false }
}

/** Итог по журналу актов (rehearsalJournal): пункт сказан САМ — принят с первого захода без промахов; иначе 'helped' (понадобился повтор) или 'none' (до пункта не дошли / не дался) */
export function drillOutcome(plan, journal) {
  const st = journal?.stages ?? {}
  return plan.drill.map((it, i) => {
    const a = st[`drill-${i}`], b = st[`drill-${i}r`]
    const clean1 = !!a && a.win > 0 && a.miss + a.fail === 0
    return { key: drillKey(it), ru: it.ru, result: clean1 ? 'self' : (a?.win ?? 0) + (b?.win ?? 0) > 0 ? 'helped' : 'none' }
  })
}

// Итог последней репетиции — его читает экран, который запустил игру (игра свой onFinished вызывает без аргументов)
let last = null
export const saveDrillResult = r => { last = r }
export const takeDrillResult = () => { const r = last; last = null; return r }
