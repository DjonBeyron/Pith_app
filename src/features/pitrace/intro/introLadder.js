// Лесенка слов «знакомства» — первой игры «Встряхни память» (решения владельца 2026-12-28): заготовленный набор, ОДИНАКОВЫЙ для всех, 6–12 слов от простых к сложным. Чистые функции без сети.
// Слова берутся ИЗ СЛОВ ОПУБЛИКОВАННЫХ МОДУЛЕЙ: у такого слова есть урок-слово и карточки, поэтому ошибку можно положить в память (memory_seed_word) и слово будет повторяться.
// Слово годится, если: оно слово опубликованного модуля с уроком-словом, не служебное (rehearsalStopWords), есть перевод (curricula.word_translations),
// озвучены и слово, и перевод голосом Пита (word_audio: ключ слова и ключ `ru:перевод` — racePlanReady.voicedWord); перевод не повторяется (в режиме «Пальцами» переводы — это пилюли).
// Откуда лесенка:
//  1) настройка app_settings.intro_ladder (LADDER_KEY), её задаёт админ: { v: 2, words: [{ word: 'meet', level: 'A1', moduleId: '…' (необязательно) }, …] } — по порядку игры, уровень A1–B2;
//     СВОЁ слово (нет в модулях — заготовленный набор владельца, не зависит от модулей): { word, level, translation: 'перевод' } — перевод задаёт админ (introLadderOwn.js);
//     записи v: 1 (без translation) читаются как раньше — это слова модулей;
//     негодные слова пропускаются (dropped — почему); годных меньше LADDER_MIN — настройка не используется;
//  2) запасной вариант — автоподбор: слова опубликованных модулей по возрастанию сложности модуля (curricula.difficulty_admin 1–3; нет — 2), потом по дате создания модуля и порядку слов;
//     из списка берутся LADDER_MAX слов равномерно от самого простого к самому сложному. При одних и тех же данных — один и тот же набор у всех.
// introLadder → { ok, why, ladder, source, dropped }: why — 'offline' (данные или библиотека озвучки не загрузились), 'few' (годных слов меньше LADDER_MIN). Не ok — знакомство не предлагается и замка нет.
import { wordKey } from '../../../shared/lib/wordAudio/wordKey.js'
import { isStopWord } from '../../rehearsal/rehearsalStopWords.js'
import { moduleTranslations, moduleWordKeys } from '../plan/racePhraseOf.js'
import { voicedWord } from '../plan/racePlanReady.js'
import { ownTranslation, ownCandidate } from './introLadderOwn.js'

export const LADDER_KEY = 'intro_ladder'
export const LADDER_MIN = 6 // = raceWords.SPRINT_MIN: меньше слов в проходе не бывает
export const LADDER_MAX = 15 // = rehearsalPlan.MAX_INTRO_WORDS: по три слова на ступень — «с нуля» (A0) и A1…B2; больше слов план знакомства не берёт
export const CEFR = ['A1', 'A2', 'B1', 'B2']
export const ZERO = 'A0' // ступень «с нуля» перед A1: три самых простых слова (в форме админки подписана «С нуля»)
export const LADDER_LEVELS = [ZERO, ...CEFR] // ступени лесенки по порядку игры
export const levelLabel = l => (l === ZERO ? 'С нуля' : l)
export const DIFF_CEFR = { 1: 'A1', 2: 'A2', 3: 'B1' } // сложность модуля от админа → уровень слова при автоподборе
const BLOCKING = ['curricula', 'lessons', 'wordAudio']

const cefrOf = v => { const s = String(v ?? '').trim().toUpperCase(); return LADDER_LEVELS.includes(s) ? s : null }
export const stepOf = level => Math.max(0, LADDER_LEVELS.indexOf(level)) // ступень 0 («с нуля») … 4 для introResult (STEP_LEVEL)

/** Настройка → [{ word (ключ слова), level, moduleId | null, translation? (только у своего слова) }] (без повторов слов, не больше LADDER_MAX); не настройка — [] */
export function normalizeLadderSetting(raw) {
  const list = Array.isArray(raw) ? raw : Array.isArray(raw?.words) ? raw.words : []
  const seen = new Set(), out = []
  for (const x of list) {
    const word = wordKey(typeof x === 'string' ? x : x?.word)
    if (!word || seen.has(word)) continue
    seen.add(word)
    const translation = ownTranslation(x?.translation)
    out.push({ word, level: cefrOf(x?.level) ?? 'A1', moduleId: !translation && x?.moduleId != null && x.moduleId !== '' ? String(x.moduleId) : null, ...(translation ? { translation } : {}) })
    if (out.length >= LADDER_MAX) break
  }
  return out
}

/** Настройка для сохранения в app_settings (форма админки): то же, в формате { v, words } */
export const ladderSetting = list => ({ v: 2, words: normalizeLadderSetting(list) })

/**
 * Слова опубликованных модулей, по возрастанию сложности: [{ text, translation, moduleId, moduleTitle, lessonId, difficulty, voiced, stop }] — каждое слово один раз (у самого простого модуля).
 * Урок-слово ищется по названию урока среди уроков модуля между Стартом и Финалом; без урока слово в лесенку не идёт (lessonId null — уроки не загрузились).
 */
export function ladderCandidates(deps = {}) {
  const lessonById = new Map((Array.isArray(deps.lessons) ? deps.lessons : []).map(l => [l.id, l]))
  const mods = (Array.isArray(deps.curricula) ? deps.curricula : []).filter(m => m?.published)
    .map(m => ({ m, diff: [1, 2, 3].includes(Number(m.difficulty_admin)) ? Number(m.difficulty_admin) : 2 }))
    .sort((a, b) => a.diff - b.diff || String(a.m.created_at ?? '').localeCompare(String(b.m.created_at ?? '')) || String(a.m.id).localeCompare(String(b.m.id)))
  const seen = new Set(), out = []
  for (const { m, diff } of mods) {
    const tr = moduleTranslations(m)
    const lessonOf = new Map((Array.isArray(m.lesson_ids) ? m.lesson_ids.slice(1, -1) : []).map(id => [wordKey(lessonById.get(id)?.title), id]))
    for (const text of moduleWordKeys(m, lessonById)) {
      if (seen.has(text) || !tr.get(text)) continue
      seen.add(text)
      out.push({ text, translation: tr.get(text), moduleId: String(m.id), moduleTitle: String(m.title ?? ''), lessonId: lessonOf.get(text) ?? null, difficulty: diff, voiced: voicedWord(text, tr.get(text), deps.wordAudio), stop: isStopWord(text) })
    }
  }
  return out
}

/** Почему слово не годится в лесенку (null — годится); этим же пользуется форма админки (admin/ladder/ladderForm.js) */
export const whyNot = c => (!c ? 'нет среди слов опубликованных модулей (или нет перевода)' : c.stop ? 'служебное слово' : !c.lessonId && !c.own ? 'нет урока-слова' : !c.voiced ? 'нет озвучки слова или перевода' : null)
const item = (c, level) => ({ text: c.text, translation: c.translation, level, step: stepOf(level), moduleId: c.moduleId, lessonId: c.lessonId, ...(c.own ? { own: true } : {}) })

/** Лесенка по настройке: { ladder, dropped: [{ word, why }] }; lib — библиотека озвучки (Map word_audio): по ней проверяется озвучка своих слов */
export function resolveLadder(setting, candidates, lib = null) {
  const ladder = [], dropped = [], used = new Set()
  for (const s of normalizeLadderSetting(setting)) {
    const c = s.translation ? ownCandidate(s, candidates, lib)
      : candidates.find(x => x.text === s.word && (!s.moduleId || x.moduleId === s.moduleId)) ?? candidates.find(x => x.text === s.word)
    const why = whyNot(c) ?? (used.has(c.translation) ? 'такой перевод уже есть в лесенке' : null)
    if (why) { dropped.push({ word: s.word, why }); continue }
    used.add(c.translation)
    ladder.push(item(c, s.level))
  }
  return { ladder, dropped }
}

/** Автоподбор: годные слова по возрастанию сложности, LADDER_MAX штук равномерно по списку */
export function autoLadder(candidates) {
  const used = new Set()
  const fit = candidates.filter(c => { if (whyNot(c) || used.has(c.translation)) return false; used.add(c.translation); return true })
  const n = Math.min(LADDER_MAX, fit.length)
  if (n < 2) return fit.map(c => item(c, DIFF_CEFR[c.difficulty]))
  const picks = [...new Set(Array.from({ length: n }, (_, i) => Math.round((i * (fit.length - 1)) / (n - 1))))]
  return picks.map(i => item(fit[i], DIFF_CEFR[fit[i].difficulty]))
}

/**
 * Лесенка первой игры. deps — данные плана (racePlanSources.loadPlanDeps: curricula, lessons, wordAudio, errors), setting — значение app_settings.intro_ladder или null.
 * → { ok, why, ladder, source: 'setting' | 'auto' | null, dropped }
 */
export function introLadder(deps = {}, setting = null) {
  const failed = (Array.isArray(deps.errors) ? deps.errors : []).some(e => BLOCKING.includes(String(e).split(':')[0]))
  if (failed || !(deps.wordAudio instanceof Map)) return { ok: false, why: 'offline', ladder: [], source: null, dropped: [] }
  const candidates = ladderCandidates(deps)
  const fromSetting = resolveLadder(setting, candidates, deps.wordAudio)
  if (fromSetting.ladder.length >= LADDER_MIN) return { ok: true, why: null, ladder: fromSetting.ladder, source: 'setting', dropped: fromSetting.dropped }
  const auto = autoLadder(candidates)
  if (auto.length >= LADDER_MIN) return { ok: true, why: null, ladder: auto, source: 'auto', dropped: fromSetting.dropped }
  return { ok: false, why: 'few', ladder: [], source: null, dropped: fromSetting.dropped }
}
