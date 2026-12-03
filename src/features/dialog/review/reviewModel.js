// Модель «Разбора» финала-диалога (админ, без говорения): все ходы, реплики Мии с переводом, допустимые ответы, реакции, подсказки Пита, стандартные реплики — и ЧЁТКИЙ список,
// чего не хватает: нет перевода, нет озвучки, нет картинки хода, замечания линтера. Чистые функции, без React.
import { linesOf, asList } from '../engine/dialogLines.js'
import { expandPattern } from '../engine/dialogPattern.js'
import { hintChunk, MAX_LEVEL } from '../engine/dialogHints.js'
import { validateDialog, nextIds } from '../engine/dialogModel.js'
import { voiceKey, spokenText, collectVoiceLines } from '../dialogVoice.js'
import { chatVoiceLines } from '../ui/dialogChatText.js'
import { ruOfDefault, defaultMiaLines, defaultPitLines, PIT_GREETING, pitPoke } from '../dialogDefaults.js'

const MAX_ANSWERS = 8
export const FIELD_NAMES = { ask: 'вопрос', rephrase: 'перефраз', reprompt: 'переспрос', choices: 'варианты', giveUp: 'идём дальше', react: 'реакция', recast: 'повтор верно', nearRecast: 'почти верно' }

/** Реплика для показа: перевод — свой (ru) или стандартный; voiced — есть озвучка в карте */
export function lineRow(line, who, voice = {}) {
  const text = String(line.text ?? '')
  const key = voiceKey(spokenText(text))
  return { text, ru: line.ru ?? ruOfDefault(text) ?? null, who, key, voiced: !!voice[key]?.url }
}

const rows = (list, who, voice) => linesOf(list).map(l => lineRow(l, who, voice))

function nextLabel(rule) {
  if (Array.isArray(rule)) return rule.map(r => `${r.if ? `если ${r.if.counter} ≥ ${r.if.gte ?? 1} → ` : ''}${r.goto ?? 'конец'}`).join('; ')
  return rule == null || rule === 'end' ? 'конец' : String(rule)
}

/** Допустимые ответы интента: развёрнутые шаблоны (≤ 8 показываем), сколько всего, открытый ли шаблон */
export function answersOf(intent) {
  const all = []
  let open = false
  for (const src of asList(intent.say)) {
    const r = expandPattern(src, { fillers: intent.fillers })
    open ||= r.open
    all.push(...r.phrases)
  }
  const uniq = [...new Set(all)]
  return { patterns: asList(intent.say), shown: uniq.slice(0, MAX_ANSWERS), total: uniq.length, open }
}

/**
 * @param dialog JSON pit-dialog; voice — карта озвучки (по умолчанию dialog.voice)
 * @returns {{ turns, defaults, pit, gaps, summary, problems }}
 */
export function buildReview(dialog, voice = dialog?.voice ?? {}) {
  const turns = [...(dialog?.turns ?? []).map(t => [t, 1]), ...(dialog?.revisit?.turns ?? []).map(t => [t, 2])].map(([t, visit]) => ({ // visit 2 — ходы второго визита (dialog.revisit)
    visit, id: t.id, role: t.role ?? '', visual: t.visual ?? null, next: nextLabel(t.next),
    mia: Object.fromEntries(['ask', 'rephrase', 'reprompt', 'choices', 'giveUp', 'pick'].map(f => [f, rows(t[f], 'mia', voice)]).filter(([, r]) => r.length)),
    intents: (t.intents ?? []).map(it => ({
      id: it.id, flags: [it.target && 'цель', it.transfer && 'перенос', it.retry && 'возврат', it.counter && `счётчик «${it.counter}»`].filter(Boolean),
      ideal: it.ideal ?? null, ...(({ patterns, shown, total, open }) => ({ patterns, shown, total, open }))(answersOf(it)), fillers: it.fillers ?? [],
      react: rows(it.react, 'mia', voice), recast: rows(it.recast, 'mia', voice), nearPrompt: rows(it.nearPrompt, 'mia', voice), nearRecast: rows(it.nearRecast, 'mia', voice), next: nextLabel(it.next ?? t.next),
    })),
    hints: Array.from({ length: MAX_LEVEL }, (_, i) => {
      const text = hintChunk(t, i + 1)
      return { level: i + 1, text, manual: !!t.hints?.[i], voiced: !text || !!voice[voiceKey(spokenText(text))]?.url }
    }),
    outs: nextIds(t),
  }))
  const defaults = [...Object.values(dialog?.side ?? {}).flatMap(v => rows(v, 'mia', voice)), ...defaultMiaLines().map(l => lineRow(l, 'mia', voice))] // боковые реплики диалога (side) + стандартные
  const pit = [{ level: 'hello', rows: [lineRow({ text: PIT_GREETING }, 'pit', voice)] }, { level: 'poke', rows: [lineRow({ text: pitPoke(dialog) }, 'pit', voice)] }, ...Object.entries(defaultPitLines()).map(([k, list]) => ({ level: k, rows: list.map(l => lineRow(l, 'pit', voice)) }))]
  const chat = chatVoiceLines(dialog).map(t => lineRow({ text: t }, 'pit', voice)) // чат Пита до и после сцены: кружок, голосовые, голосовые заключения
  const gaps = { noRu: [], noVoice: [], noVisual: [], problems: [] }
  const where = (turnId, field) => (field === 'chat' ? 'чат Пита (до / после сцены)' : turnId ? `ход «${turnId}», ${FIELD_NAMES[field] ?? field}` : 'стандартная реплика')
  const check = (list, turnId, field) => list.forEach(r => {
    if (r.who === 'mia' && !r.ru) gaps.noRu.push({ where: where(turnId, field), text: r.text })
    if (!r.voiced) gaps.noVoice.push({ where: where(turnId, field), text: r.text, who: r.who })
  })
  for (const t of turns) {
    Object.entries(t.mia).forEach(([f, r]) => check(r, t.id, f))
    t.intents.forEach(it => ['react', 'recast', 'nearRecast', 'nearPrompt'].forEach(f => check(it[f], t.id, f)))
    if (!t.visual) gaps.noVisual.push(t.id)
  }
  check(defaults, null, 'default')
  pit.forEach(g => check(g.rows, null, 'pit'))
  check(chat, null, 'chat')
  for (const t of turns) t.hints.filter(h => h.text && !h.voiced).forEach(h => gaps.noVoice.push({ where: `ход «${t.id}», подсказка ${h.level}`, text: h.text, who: 'pit' }))
  gaps.problems = validateDialog(dialog)
  const lines = collectVoiceLines(dialog)
  const uniqNoVoice = new Set(gaps.noVoice.map(g => voiceKey(spokenText(g.text))))
  const summary = {
    turns: turns.length, lines: lines.length, voiced: lines.filter(l => voice[l.key]?.url).length, noRu: gaps.noRu.length, noVoice: uniqNoVoice.size, noVisual: gaps.noVisual.length,
    errors: gaps.problems.filter(p => p.level === 'error').length, warns: gaps.problems.filter(p => p.level === 'warn').length,
  }
  summary.ready = !summary.noRu && !summary.noVoice && !summary.noVisual && !summary.errors
  return { turns, defaults, pit, chat, gaps, summary }
}
