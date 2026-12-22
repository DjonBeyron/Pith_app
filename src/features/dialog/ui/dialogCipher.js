// «Шифр» подсказок хода (владелец 2026-12-21): поднявшиеся подсказки сначала зашифрованы и плавно расшифровываются слева направо, по очереди. Здесь — чистая часть: какой текст показать в момент t.
export const CIPHER_STEP_MS = 85 // как часто меняются случайные знаки (2026-12-21: реже и мягче, было 55)
export const CIPHER_GAP_MS = 150 // пауза между подсказками (было 120)
export const CIPHER_LEAD_MS = 100 // пауза до первой подсказки
export const CIPHER_FADE_MS = 200 // последние мс подсказки: шифр плавно гаснет, настоящий текст проявляется (opacity, без «щелчка» букв)
const LOW = 'abcdefghijklmnopqrstuvwxyz', UP = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ', NUM = '0123456789'
const isLetter = ch => /\p{L}/u.test(ch), isDigit = ch => /\p{N}/u.test(ch)

/** Сколько мс расшифровывается подсказка длиной len: 750…880 мс (2026-12-21: «плавнее, дольше»; три подсказки с паузами — около 3 с) */
export const cipherDur = len => Math.min(880, Math.max(750, 480 + len * 16))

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

export const CIPHER_TOTAL_MS = 3100 // весь набор — не дольше (длинный набор, например «дерево» из пяти пилюль, расшифровывается быстрее: длительности сжимаются, но не короче 420 мс)

/** Расписание подсказок по очереди: lens — длины текстов в порядке показа → [{ start, dur }] (мс от появления столбика) */
export function cipherQueue(lens) {
  const raw = lens.map(cipherDur)
  const free = CIPHER_TOTAL_MS - CIPHER_LEAD_MS - CIPHER_GAP_MS * Math.max(0, lens.length - 1)
  const k = Math.min(1, free / Math.max(1, raw.reduce((a, b) => a + b, 0)))
  let end = 0
  return raw.map((d, i) => {
    const dur = Math.round(k < 1 ? Math.max(420, d * k) : d), start = i ? end + CIPHER_GAP_MS : CIPHER_LEAD_MS
    end = start + dur
    return { start, dur }
  })
}

/** seed из текста (чтобы у разных подсказок шифр разный, а у одной и той же — один) */
export const seedOf = text => [...text].reduce((h, ch) => (Math.imul(h, 31) + ch.codePointAt(0)) >>> 0, 7)
