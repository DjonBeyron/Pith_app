// Цветные пары слов в репетиции (владелец 2026-12-20: «large — большую выделится одним цветом»). Чистые функции, без React.
// Формат в данных урока (шаг: pairs): [[английское, русское], …] — например [['large', 'большую'], ['Both', 'обе']]. Слова ищутся целиком, без учёта регистра и вида апострофа,
// знаки между словами фразы не мешают («нет, спасибо»). У каждой пары свой цвет (0…3 по порядку), пара ключевой фразы модуля — лаймовая (4, как .plsnKey): «I'm trying to» = «я стараюсь».
import { splitKey } from './keyPhrase.js'

export const PAIR_COLORS = 5 // 0 оранжевый, 1 розовый, 2 голубой, 3 фиолетовый, 4 лаймовый (фирменный #b6fe3b; цвета — .plsnPc в dialog-lesson.css)
const norm = s => String(s ?? '').toLowerCase().replace(/[\u2019\u2018\u02bc`]/g, "'")
const wordsOf = s => norm(s).split(/[^\p{L}\p{N}']+/u).filter(Boolean)
const esc = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

/** Сырые пары из данных → [[en, ru]] без пустых и кривых */
export const pairsOf = raw => (Array.isArray(raw) ? raw : []).map(p => (Array.isArray(p) ? [String(p[0] ?? '').trim(), String(p[1] ?? '').trim()] : null)).filter(p => p && p[0] && p[1])

/** Цвет i-й пары: ключевая фраза — 4, остальные по кругу 0…3 в порядке появления */
export function pairColor(pairs, i, key = '') {
  const k = wordsOf(key).join(' ')
  if (k && wordsOf(pairs[i]?.[0]).join(' ') === k) return PAIR_COLORS - 1
  let n = 0
  for (let j = 0; j < i; j += 1) if (!(k && wordsOf(pairs[j][0]).join(' ') === k)) n += 1
  return n % (PAIR_COLORS - 1)
}

/** Куски текста с метками пар: [{ start, end, c }] (side: 0 — английская сторона, 1 — русская); длинные фразы раньше, пересечений нет */
export function pairRanges(text, pairs, side = 0, key = '') {
  const src = norm(text), out = []
  const order = pairs.map((p, i) => ({ w: wordsOf(p[side]), i })).filter(x => x.w.length).sort((a, b) => b.w.join(' ').length - a.w.join(' ').length)
  for (const { w, i } of order) {
    const re = new RegExp(`(?<![\\p{L}\\p{N}'])${w.map(esc).join("[^\\p{L}\\p{N}']+")}(?![\\p{L}\\p{N}'])`, 'giu')
    for (const m of src.matchAll(re)) {
      const s = m.index, e = s + m[0].length
      if (!out.some(r => s < r.end && e > r.start)) out.push({ start: s, end: e, c: pairColor(pairs, i, key) })
    }
  }
  return out.sort((a, b) => a.start - b.start)
}

/** Текст → сплошные куски [{ text, key, c }]: ключевая фраза — ОДИН кусок (единая линия подчёркивания, пробелы внутри включены), пара — кусок с цветом c (у остальных c = -1); склейка текста без потерь */
export function markText(text, { key = '', pairs = [], side = 0 } = {}) {
  const src = String(text ?? '')
  const keyR = []
  let at = 0
  for (const c of splitKey(src, key)) { if (c.key) keyR.push({ start: at, end: at + c.text.length }); at += c.text.length }
  const prs = pairRanges(src, pairs, side, key).filter(r => !keyR.some(k => r.start < k.end && r.end > k.start))
  const marks = [...keyR.map(r => ({ ...r, key: true, c: -1 })), ...prs.map(r => ({ ...r, key: false }))].sort((a, b) => a.start - b.start)
  const out = []
  let pos = 0
  for (const m of marks) {
    if (m.start > pos) out.push({ text: src.slice(pos, m.start), key: false, c: -1 })
    out.push({ text: src.slice(m.start, m.end), key: m.key, c: m.c })
    pos = m.end
  }
  if (pos < src.length || !out.length) out.push({ text: src.slice(pos), key: false, c: -1 })
  return out
}

/** Слова фразы сверху (токены) → цвет пары на каждое слово (-1 — без пары); слова подряд, знаки по краям не мешают */
export function tokenPairs(tokens, pairs, key = '') {
  const res = tokens.map(() => -1), t = tokens.map(w => wordsOf(w).join(' '))
  const order = pairs.map((p, i) => ({ w: wordsOf(p[0]), i })).filter(x => x.w.length).sort((a, b) => b.w.length - a.w.length)
  for (const { w, i } of order) {
    for (let s = 0; s + w.length <= t.length; s += 1) {
      if (w.every((x, j) => t[s + j] === x && res[s + j] < 0)) { const c = pairColor(pairs, i, key); for (let j = 0; j < w.length; j += 1) res[s + j] = c }
    }
  }
  return res
}
