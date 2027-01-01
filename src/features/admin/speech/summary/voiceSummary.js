import { CAT_LINES } from '../../../player/modules/rotate-phone/wordLaneCatLines.js'
import { INTRO_LINES } from '../../../pitrace/intro/introLines.js'
import { isMiaLine } from '../../../pitrace/mia/miaLines.js'
import { scenarioIds } from '../../../timeline/check/scenarioBuild.js'
import { normalizeLadderSetting, ladderCandidates } from '../../../pitrace/intro/introLadder.js'
import { ruKey } from '../../../pitrace/plan/racePlanReady.js'
import { wordKey } from '../../../../shared/lib/wordAudio/wordKey.js'
import { voiceJobs as postJobs } from '../../../posts/postCheck.js'
import { normalizePost, statusOf } from '../../../posts/postModel.js'
import { voiceStats } from '../../../dialog/dialogVoice.js'
import { auditLine, AUDIT_MISSING } from '../voiceAudit.js'
import { introVoiceBlocks } from '../introVoiceBlocks.js'

// Сводка «Что не озвучено» (Админ → «Голос», самый верх): ОДИН список разделов — где в приложении звучит голос, сколько озвучено и
// сколько не хватает. Чистая функция от уже прочитанных данных (voiceSummaryLoad.js); красный счётчик на вкладке «Голос» — сумма этой же
// сводки (useVoiceNeed.js), поэтому числа в двух местах не расходятся.
// Раздел: { id, group, title, where (где это слышит ученик), total, done, need (не хватает: нет звука ИЛИ текст изменён), stale (из них —
//   текст изменён, надо переозвучить), lines (id реплик каталога к озвучке), words ([{ key, text }] записи библиотеки слов к озвучке),
//   open — куда вести: { block: testid блока этой вкладки } | { sub: вкладка админки } | null, path — путь словами, если кнопкой не открыть,
//   unknown — данные не прочитались (раздел в сумму не входит) }
// Устаревшая озвучка («текст изменён — переозвучить») считается недостающей и показывается отдельным числом.
const has = (lib, key) => !!(key && lib instanceof Map && lib.get(key)?.url)
const src = raw => (raw && typeof raw === 'object' ? raw.lines ?? raw : {})

function linesPart(defs, raw) {
  const s = src(raw), audit = defs.map(d => ({ id: d.id, ...auditLine(d, s?.[d.id]) })).filter(e => e.status !== 'skip')
  const miss = audit.filter(e => AUDIT_MISSING.includes(e.status))
  return { total: audit.length, done: audit.length - miss.length, need: miss.length, stale: miss.filter(e => e.status === 'stale').length, lines: miss.map(e => e.id), words: [] }
}
function wordsPart(pairs, lib) { // pairs — [{ key, text }] всё, что должно быть озвучено (повторы ключей убираются)
  const seen = new Set(), all = pairs.filter(p => p.key && !seen.has(p.key) && seen.add(p.key))
  const miss = all.filter(p => !has(lib, p.key))
  return { total: all.length, done: all.length - miss.length, need: miss.length, stale: 0, lines: [], words: miss.map(p => ({ key: p.key, text: p.text })) }
}
const unknown = { total: 0, done: 0, need: 0, stale: 0, lines: [], words: [], unknown: true }
const pairsOf = (word, translation) => [{ key: wordKey(word), text: word }, { key: ruKey(translation), text: translation }]

const INTRO_META = {
  'intro-feed': { title: 'приглашение в ленте', where: 'Слайд Пита в ленте: он зовёт новичка в первую игру.' },
  'intro-game': { title: 'первая игра', where: 'Что Пит говорит в начале и в конце первой игры новичка.' },
  'intro-after': { title: 'после игры', where: 'Рассказ Пита во вкладке «Моя память» и окно «Игра не закончена».' },
}

/** Слова сохранённой лесенки → пары «слово + перевод Питом»; лесенка не сохранена — пусто (игра берёт слова уроков) */
function ladderPairs(setting, deps) {
  const by = new Map(ladderCandidates(deps ?? {}).map(c => [c.text, c]))
  return normalizeLadderSetting(setting).flatMap(r => { const tr = r.translation ?? by.get(r.word)?.translation; return tr ? pairsOf(r.word, tr) : [{ key: wordKey(r.word), text: r.word }] })
}

/**
 * @param {object} b — { cat (сырые настройки реплик | undefined — не прочитались), lib (Map word_audio | null), deps (loadPlanDeps | null),
 *   racePlan ({ total, done } из таблицы Пита | null — вкладку «Голос» ещё не открывали),
 *   ladder (настройка лесенки | undefined), posts ([строки постов] | null), finals ([{ lessonId, title, dialog }] | null) }
 */
export function voiceSections(b = {}) {
  const catOk = b.cat !== undefined, libOk = b.lib instanceof Map
  const introRows = INTRO_LINES.map(l => ({ id: l.id })), defOf = new Map(CAT_LINES.map(d => [d.id, d]))
  const out = []
  for (const blk of introVoiceBlocks(introRows)) {
    const m = INTRO_META[blk.id] ?? { title: blk.title, where: blk.hint }
    out.push({ id: blk.id, group: 'Знакомство', ...m, ...(catOk ? linesPart(blk.rows.map(r => defOf.get(r.id)).filter(Boolean), b.cat) : unknown), open: { block: `rv-${blk.id}` } })
  }
  out.push({ id: 'ladder', group: 'Знакомство', title: 'слова первой игры', where: 'Слова первой игры: Пит говорит слово и его перевод.',
    ...(libOk && b.ladder !== undefined ? wordsPart(ladderPairs(b.ladder, b.deps), b.lib) : unknown), open: { sub: 'launch' }, path: 'Админка → «Запуск» → «Первая игра новичка»' })
  const play = [...scenarioIds()].map(id => defOf.get(id)).filter(Boolean) // только реплики, которые звучат в сегодняшней игре
  out.push({ id: 'race-pit', group: 'Встряхни память', title: 'реплики Пита', where: 'Всё, что Пит говорит в игре «Встряхни память» готовыми репликами.', ...(catOk ? linesPart(play.filter(d => !isMiaLine(d.id)), b.cat) : unknown), open: { block: 'race-voice' } })
  out.push({ id: 'race-mia', group: 'Встряхни память', title: 'реплики Мии', where: 'Эпизод с Мией внутри игры («Допрос у Мии»).', ...(catOk ? linesPart(play.filter(d => isMiaLine(d.id)), b.cat) : unknown), open: { block: 'mia-voice' } })
  if (b.racePlan) out.push({ id: 'race-plan', group: 'Встряхни память', title: 'фразы, смыслы и переводы плана игры', where: 'Фразы целиком, их смыслы, ситуации и переводы слов — для плана, выбранного на стенде ниже. Озвучиваются в разделе реплик Пита.',
    total: b.racePlan.total, done: b.racePlan.done, need: b.racePlan.total - b.racePlan.done, stale: 0, lines: [], words: [], open: { block: 'race-voice' } })
  out.push({ id: 'race-words', group: 'Встряхни память', title: 'слова уроков и их переводы', where: 'Слова опубликованных модулей: Пит говорит слово и перевод в игре.',
    ...(libOk && b.deps ? wordsPart(ladderCandidates(b.deps).flatMap(c => pairsOf(c.text, c.translation)), b.lib) : unknown), open: null })
  const posts = Array.isArray(b.posts) ? b.posts.map(normalizePost).filter(p => statusOf(p) !== 'draft') : null
  out.push({ id: 'posts', group: 'Посты ленты', title: 'живые фразы', where: 'Фразы в постах ленты (тап по фразе) и слова игры поста. Черновики не считаются.',
    ...(libOk && posts ? wordsPart(posts.flatMap(p => postJobs(p, new Map())), b.lib) : unknown), open: { sub: 'posts' }, path: 'Админка → «Посты»' })
  const finals = Array.isArray(b.finals) ? b.finals.filter(f => f?.dialog) : null
  const fin = finals?.map(f => voiceStats(f.dialog, f.dialog.voice ?? {})) ?? []
  const ft = fin.reduce((n, s) => n + s.mia.total + s.pit.total, 0), fd = fin.reduce((n, s) => n + s.mia.done + s.pit.done, 0)
  out.push({ id: 'finals', group: 'Финалы модулей', title: 'чат Пита и сцена с собеседником', where: 'Финал-диалог в конце модуля: реплики собеседника и подсказки Пита.',
    ...(finals ? { total: ft, done: fd, need: ft - fd, stale: 0, lines: [], words: [] } : unknown), open: null, path: 'Уроки → модуль → холст → «Финал» → «Озвучить»' })
  return out
}

/** Итог по всей сводке: { need, stale, unknown (сколько разделов не прочиталось) } */
export function voiceTotal(sections) {
  return { need: sections.reduce((n, s) => n + s.need, 0), stale: sections.reduce((n, s) => n + s.stale, 0), unknown: sections.filter(s => s.unknown).length }
}

/** Одна строка состояния сводки */
export function summaryLine(sections) {
  const t = voiceTotal(sections)
  if (t.need) return `Не озвучено: ${t.need}${t.stale ? ` (из них текст изменён — ${t.stale})` : ''}`
  return t.unknown ? 'Часть разделов не прочиталась — открой список' : 'Всё озвучено ✓'
}
