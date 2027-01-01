// Форма «Лесенка первой игры» (Админ → «Запуск») — чистая часть, без сети и интерфейса.
// Лесенка — слова, с которых начинается знакомство нового человека с игрой «Встряхни память»: 6–15 слов от простых к трудным,
// одинаковые для всех. Всё, что решает игра (какие слова годятся, автоподбор, как читается настройка), берётся из
// pitrace/intro/introLadder.js — здесь только то, что нужно форме: список слов для выбора, строки формы, проверка перед сохранением.
import { wordKey } from '../../../shared/lib/wordAudio/wordKey.js'
import { moduleTranslations, moduleWordKeys } from '../../pitrace/plan/racePhraseOf.js'
import { ruKey } from '../../pitrace/plan/racePlanReady.js'
import { isOwn, ownView } from './ladderOwn.js'
import { LADDER_LEVELS as CEFR, levelLabel, DIFF_CEFR, LADDER_MIN, LADDER_MAX, ladderCandidates, autoLadder, introLadder, normalizeLadderSetting, ladderSetting, whyNot } from '../../pitrace/intro/introLadder.js'

export { CEFR, levelLabel, LADDER_MIN, LADDER_MAX } // CEFR здесь — ступени лесенки: «с нуля» (A0) и A1…B2
export const EMPTY_SETTING = { v: 1, words: [] } // «своей лесенки нет»: игра берёт автоподбор

// Причины «слово не годится» простыми словами: что сделать, чтобы стало годным
const NO_TRANSLATION = 'нет перевода — добавь перевод слова в модуле'
const NOT_FOUND = 'такого слова нет в опубликованных модулях'
const PLAIN = {
  'служебное слово': 'служебное слово (the, a, to…) — в игре таких не бывает',
  'нет урока-слова': 'у слова нет урока в модуле — ошибку будет некуда положить в память',
}

function voiceWhy(c, lib) {
  if (!(lib instanceof Map)) return 'нет озвучки'
  const word = !!lib.get(wordKey(c.text))?.url, ru = !!lib.get(ruKey(c.translation))?.url
  return !word && !ru ? 'не озвучены ни слово, ни перевод' : !word ? 'слово не озвучено' : 'перевод не озвучен голосом Пита'
}

/**
 * Все слова опубликованных модулей для выбора: [{ word, translation, moduleId, moduleTitle, level (предлагаемый), why }].
 * why — почему слово нельзя взять (null — можно). Слова без перевода тоже в списке — чтобы было видно, чего им не хватает.
 */
export function ladderPool(deps = {}) {
  const pool = ladderCandidates(deps).map(c => {
    const why = whyNot(c)
    return { word: c.text, translation: c.translation, moduleId: c.moduleId, moduleTitle: c.moduleTitle, level: DIFF_CEFR[c.difficulty] ?? 'A2', why: !why ? null : PLAIN[why] ?? voiceWhy(c, deps.wordAudio) }
  })
  const seen = new Set(pool.map(p => p.word))
  const lessonById = new Map((Array.isArray(deps.lessons) ? deps.lessons : []).map(l => [l.id, l]))
  for (const m of (Array.isArray(deps.curricula) ? deps.curricula : []).filter(x => x?.published)) {
    const tr = moduleTranslations(m)
    for (const text of moduleWordKeys(m, lessonById)) {
      if (seen.has(text) || tr.get(text)) continue
      seen.add(text)
      pool.push({ word: text, translation: '', moduleId: String(m.id), moduleTitle: String(m.title ?? ''), level: 'A2', why: NO_TRANSLATION })
    }
  }
  return pool
}

/** Строки формы из сохранённой настройки: [{ word, level, moduleId }] */
export const rowsOfSetting = setting => normalizeLadderSetting(setting)
/** Строки формы из автоподбора — те же слова, что игра взяла бы сама */
export const rowsOfAuto = deps => autoLadder(ladderCandidates(deps)).map(w => ({ word: w.text, level: w.level, moduleId: w.moduleId }))
/** Что сохранять */
export const settingOfRows = rows => ladderSetting(rows)

/** По чему игра пойдёт на самом деле: { ok, source: 'setting' | 'auto' | null, why, words: [{ word, translation, level, moduleTitle }], dropped } */
export function ladderNow(deps, setting, pool = ladderPool(deps)) {
  const l = introLadder(deps, setting)
  const title = new Map(pool.map(p => [`${p.moduleId}:${p.word}`, p.moduleTitle]))
  return { ok: l.ok, source: l.source, why: l.why, hasSetting: rowsOfSetting(setting).length > 0, dropped: l.dropped, words: l.ladder.map(w => ({ word: w.text, translation: w.translation, level: w.level, own: !!w.own, moduleTitle: title.get(`${w.moduleId}:${w.text}`) ?? '' })) }
}

/** Строки формы для показа: к каждой — перевод, модуль и почему не годится (null — годится); lib — библиотека озвучки (для своих слов) */
export function viewRows(rows, pool, lib = null) {
  const used = new Set()
  return rows.map(r => {
    const c = isOwn(r) ? ownView(r, pool, lib) : pool.find(p => p.word === r.word)
    let why = !c ? NOT_FOUND : c.why
    if (!why && used.has(c.translation)) why = 'такой перевод уже есть у слова выше — в игре переводы не должны повторяться'
    if (!why) used.add(c.translation)
    return { ...r, translation: c?.translation ?? '', moduleTitle: c?.moduleTitle ?? '', own: !!c?.own, voice: c?.voice ?? null, why }
  })
}

/**
 * Можно ли сохранять и что подсказать: { count, block (почему нельзя, null — можно), warnings: [текст] }.
 * Запрет: слов не 6–15 или есть негодные (игра их пропустит, и слов станет меньше, чем видно в форме).
 */
export function checkRows(rows, pool, lib = null) {
  const view = viewRows(rows, pool, lib), bad = view.filter(r => r.why), count = rows.length
  let block = null
  if (count < LADDER_MIN) block = `Нужно от ${LADDER_MIN} до ${LADDER_MAX} слов, сейчас ${count} — добавь ещё ${LADDER_MIN - count}`
  else if (count > LADDER_MAX) block = `Нужно от ${LADDER_MIN} до ${LADDER_MAX} слов, сейчас ${count} — убери ${count - LADDER_MAX}`
  else if (bad.length) block = `Есть слова, которые игра не возьмёт: ${bad.map(r => r.word).join(', ')} — убери их или исправь причину (она написана у слова)`
  const warnings = []
  const steps = rows.map(r => CEFR.indexOf(r.level))
  if (steps.some((s, i) => i > 0 && s < steps[i - 1])) warnings.push('Уровни идут не по возрастанию. Игра задаёт слова в этом порядке — лучше от простых к трудным.')
  const thin = CEFR.filter(l => { const n = rows.filter(r => r.level === l).length; return n > 0 && n < 3 })
  if (thin.length) warnings.push(`Точнее всего — по три слова на уровень (два из трёх верно — уровень взят). Меньше трёх слов: ${thin.join(', ')}.`)
  if (count && !rows.some(r => r.level === 'B2')) warnings.push('В лесенке нет слов уровня B2 — игра не сможет определить человеку уровень «сложно».')
  return { count, block, warnings }
}

// Правки списка (всегда новый массив)
export function moveRow(rows, i, dir) {
  const j = i + dir
  if (i < 0 || i >= rows.length || j < 0 || j >= rows.length) return rows
  const next = [...rows]
  ;[next[i], next[j]] = [next[j], next[i]]
  return next
}
export const removeRow = (rows, i) => rows.filter((_, k) => k !== i)
export const setRowLevel = (rows, i, level) => (CEFR.includes(level) ? rows.map((r, k) => (k === i ? { ...r, level } : r)) : rows)
/** Добавить слово из списка: негодное, уже добавленное и лишнее (сверх LADDER_MAX) не добавляются */
export function addRow(rows, cand) {
  if (!cand || cand.why || rows.length >= LADDER_MAX || rows.some(r => r.word === cand.word)) return rows
  return [...rows, { word: cand.word, level: cand.level, moduleId: cand.moduleId }]
}

/** Слова для выбора по строке поиска (слово, перевод, название модуля); уже добавленные помечены */
export function searchPool(pool, query, rows = []) {
  const q = String(query ?? '').trim().toLowerCase()
  const inRows = new Set(rows.map(r => r.word))
  return pool
    .filter(p => !q || p.word.includes(q) || p.translation.toLowerCase().includes(q) || p.moduleTitle.toLowerCase().includes(q))
    .map(p => ({ ...p, added: inRows.has(p.word) }))
    .sort((a, b) => Number(!!a.why) - Number(!!b.why) || CEFR.indexOf(a.level) - CEFR.indexOf(b.level) || a.word.localeCompare(b.word))
}

const sig = rows => JSON.stringify(rows.map(r => [r.word, r.level, r.translation ?? '']))
/** Есть ли несохранённые изменения */
export const isDirty = (rows, savedRows) => sig(rows) !== sig(savedRows)
