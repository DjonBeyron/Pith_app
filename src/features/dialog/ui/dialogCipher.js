// «Шифр» подсказок хода (владелец 2026-12-21): поднявшиеся подсказки сначала зашифрованы и плавно расшифровываются слева направо, по очереди. Здесь — чистая часть: какой текст показать в момент t.
export const CIPHER_STEP_MS = 55 // как часто меняются случайные знаки
export const CIPHER_GAP_MS = 120 // пауза между подсказками
export const CIPHER_LEAD_MS = 80 // пауза до первой подсказки
const LOW = 'abcdefghijklmnopqrstuvwxyz', UP = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ', NUM = '0123456789'
const isLetter = ch => /\p{L}/u.test(ch), isDigit = ch => /\p{N}/u.test(ch)

/** Сколько мс расшифровывается подсказка длиной len: 450…540 мс (три подсказки с паузами — около 2 с) */
export const cipherDur = len => Math.min(540, Math.max(450, 260 + len * 18))

// детерминированный «случайный» индекс из (seed, позиция, кадр шифра)
function mix(a, b, c) {
  let h = (a ^ Math.imul(b + 1, 0x9e3779b1) ^ Math.imul(c + 7, 0x85ebca6b)) >>> 0
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d) >>> 0
  h = Math.imul(h ^ (h >>> 12), 0x297a2d39) >>> 0
  return (h ^ (h >>> 15)) >>> 0
}

/** Текст в момент t (мс от начала расшифровки этой подсказки): слева направо открыты первые floor(t/dur·n) знаков, остальные буквы и цифры — случайные той же «породы» (регистр сохраняется),
 *  пробелы и знаки препинания на месте. t ≥ dur — готовый текст. Детерминирован при заданном seed. */
export function cipherAt(text, t, seed = 0, dur = cipherDur(text.length)) {
  if (t >= dur) return text
  const chars = [...text], n = chars.length
  const shown = t <= 0 ? 0 : Math.floor((t / dur) * n)
  const frame = Math.floor(Math.max(t, 0) / CIPHER_STEP_MS)
  return chars.map((ch, i) => {
    if (i < shown) return ch
    const pool = isDigit(ch) ? NUM : !isLetter(ch) ? null : ch === ch.toUpperCase() && ch !== ch.toLowerCase() ? UP : LOW
    return pool ? pool[mix(seed, i, frame) % pool.length] : ch
  }).join('')
}

/** Расписание подсказок по очереди: lens — длины текстов в порядке показа → [{ start, dur }] (мс от появления столбика) */
export function cipherQueue(lens) {
  let end = 0
  return lens.map((len, k) => {
    const start = k ? end + CIPHER_GAP_MS : CIPHER_LEAD_MS, dur = cipherDur(len)
    end = start + dur
    return { start, dur }
  })
}

/** seed из текста (чтобы у разных подсказок шифр разный, а у одной и той же — один) */
export const seedOf = text => [...text].reduce((h, ch) => (Math.imul(h, 31) + ch.codePointAt(0)) >>> 0, 7)
