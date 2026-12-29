// Пост ленты (решения владельца 2026-12-29) — чистая модель без сети и React. Пост = карусель из 1–5 слайдов, слайд — один из трёх шаблонов:
//  • pairs   — «пары»: 1–2 строки { en, ru, img, play } — слева фраза и перевод, справа фото;
//  • photo   — «фото с подписью»: 1–2 блока { img, en, ru, note, ex, exRu, play } — фото, сверху слово (en) = пояснение (note), снизу пример (ex);
//  • formula — «формула»: три части { en, ru, img?, play } (A + B = C) и строка-пояснение note.
// Картинки — без вшитого текста: текст рисует приложение, английские фразы «живые» (тап — звук, перевод по настройке поста).
// play — фраза «играет»: её пара «английский + перевод» идёт в игру при посте (postCheck.gameOf).
// Озвучка — общая библиотека word_audio (shared/lib/wordAudio): слово или фраза без знаков внутри — обычный ключ слова (wordKey),
// фраза со знаками внутри («Come on, let's go!») — ключ `say:…` (postKey); перевод голосом Пита для игры — `ru:перевод`.
import { wordKey, cleanWordText } from '../../shared/lib/wordAudio/wordKey.js'

export const POST_FORMAT = 'pithy-post'
export const SLIDE_TYPES = ['pairs', 'photo', 'formula']
export const MAX_SLIDES = 5
export const MAX_ROWS = 2
export const LIMITS = { title: 80, en: 60, ru: 60, note: 110 }
export const TRANSLATION_MODES = ['always', 'tap']
export const STATUSES = ['draft', 'preview', 'published']

const str = (v, max) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, max)
const url = v => (typeof v === 'string' && /^(https?:|blob:|data:image\/|\/)/.test(v.trim()) ? v.trim() : '')
const phrase = raw => ({ en: str(raw?.en, LIMITS.en), ru: str(raw?.ru, LIMITS.ru), play: !!raw?.play })
const row = raw => ({ ...phrase(raw), img: url(raw?.img) })
const block = raw => ({ ...row(raw), note: str(raw?.note, LIMITS.note), ex: str(raw?.ex, LIMITS.en), exRu: str(raw?.exRu, LIMITS.ru) })
const list = (v, fn, min, max) => { const a = (Array.isArray(v) ? v : []).slice(0, max).map(fn); while (a.length < min) a.push(fn({})); return a }

/** Пустой слайд шаблона */
export function emptySlide(type) {
  if (type === 'photo') return { type, blocks: [block({})] }
  if (type === 'formula') return { type, parts: list([], row, 3, 3), note: '' }
  return { type: 'pairs', rows: [row({})] }
}

/** Что угодно → слайд или null (неизвестный шаблон) */
export function normalizeSlide(raw) {
  if (!raw || !SLIDE_TYPES.includes(raw.type)) return null
  if (raw.type === 'pairs') return { type: 'pairs', rows: list(raw.rows, row, 1, MAX_ROWS) }
  if (raw.type === 'photo') return { type: 'photo', blocks: list(raw.blocks, block, 1, MAX_ROWS) }
  return { type: 'formula', parts: list(raw.parts, row, 3, 3), note: str(raw.note, LIMITS.note) }
}

export const statusOf = p => (!p?.published ? 'draft' : p.previewOnly ? 'preview' : 'published')
export const statusFlags = s => ({ published: s !== 'draft', previewOnly: s === 'preview' })

/** Что угодно (строка базы, JSON владельца, черновик) → пост */
export function normalizePost(raw = {}) {
  const mode = raw.showTranslation ?? raw.show_translation
  return {
    id: raw.id ? String(raw.id) : null,
    title: str(raw.title, LIMITS.title),
    slides: (Array.isArray(raw.slides) ? raw.slides : []).map(normalizeSlide).filter(Boolean).slice(0, MAX_SLIDES),
    showTranslation: TRANSLATION_MODES.includes(mode) ? mode : 'always',
    gameEnabled: (raw.gameEnabled ?? raw.game_enabled) !== false,
    published: !!raw.published,
    previewOnly: !!(raw.previewOnly ?? raw.preview_only),
    sort: Number.isFinite(Number(raw.sort)) ? Number(raw.sort) : 0,
    updatedAt: raw.updatedAt ?? raw.updated_at ?? null,
  }
}

/** Пост → строка таблицы feed_posts */
export const postRow = p => ({ id: p.id, title: p.title, slides: p.slides, show_translation: p.showTranslation, game_enabled: p.gameEnabled, published: p.published, preview_only: p.previewOnly, sort: p.sort })

/** Пост → JSON для владельца (экспорт / подготовка текстом): без id и статуса */
export const postJson = p => ({ format: POST_FORMAT, v: 1, title: p.title, showTranslation: p.showTranslation, gameEnabled: p.gameEnabled, slides: p.slides })

/** Текст JSON → { post } | { error } (ошибка — простыми словами) */
export function parsePostJson(text) {
  let raw
  try { raw = JSON.parse(text) } catch { return { error: 'bad' } }
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return { error: 'bad' }
  if (raw.format && raw.format !== POST_FORMAT) return { error: 'format' }
  const post = normalizePost({ ...raw, id: null, published: false, previewOnly: false })
  return post.slides.length ? { post } : { error: 'empty' }
}

/** Ключ озвучки английской фразы в word_audio; null — озвучить нельзя (нет латинских букв) */
export function postKey(en) {
  const k = wordKey(en)
  if (k) return k
  const flat = cleanWordText(en).toLowerCase().replace(/[^a-z0-9' -]+/g, ' ').replace(/\s+/g, ' ').trim()
  return /[a-z]/.test(flat) ? `say:${flat}` : null
}

/**
 * Все английские фразы поста по порядку: [{ id, slide, en, ru, play, kind: 'phrase' | 'example', key }].
 * id — место фразы («0.1» — слайд 0, строка 1; пример блока — «0.1.ex»); пустые en пропускаются.
 */
export function phrasesOf(post) {
  const out = []
  const add = (id, slide, en, ru, play, kind = 'phrase') => { if (en) out.push({ id, slide, en, ru, play: !!play, kind, key: postKey(en) }) }
  ;(post?.slides ?? []).forEach((s, i) => {
    if (s.type === 'pairs') s.rows.forEach((r, j) => add(`${i}.${j}`, i, r.en, r.ru, r.play))
    if (s.type === 'photo') s.blocks.forEach((b, j) => { add(`${i}.${j}`, i, b.en, b.ru, b.play); add(`${i}.${j}.ex`, i, b.ex, b.exRu, false, 'example') })
    if (s.type === 'formula') s.parts.forEach((p, j) => add(`${i}.${j}`, i, p.en, p.ru, p.play))
  })
  return out
}
