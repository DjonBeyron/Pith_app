// Высота голоса в записи речи — для автопроверки озвучки (takeCheck.js). Чистая функция над сэмплами (Float32Array, моно): автокорреляция по коротким окнам, без DOM и Web Audio.
// Окно FRAME_MS, шаг HOP_MS; окно считается «голосом», если оно не тихое и лучший сдвиг автокорреляции достаточно похож на само окно (VOICED_MIN). Ищем основной тон в пределах человеческой речи MIN_HZ…MAX_HZ.
// → { medianHz — обычная высота голоса в записи, endRatio — высота в конце фразы относительно обычной (меньше 1 — голос опускается, больше 1 — поднимается), voiced — доля окон с голосом, frames }.
export const FRAME_MS = 40
export const HOP_MS = 10
export const MIN_HZ = 70
export const MAX_HZ = 400
export const VOICED_MIN = 0.5
export const END_MS = 300 // «конец фразы» — последние столько миллисекунд голоса
const QUIET_REL = 0.1     // окно тише 10 % самого громкого — тишина

const median = list => { if (!list.length) return 0; const s = [...list].sort((a, b) => a - b), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2 }

/** Основной тон одного окна: Гц или 0 (не голос) */
export function frameHz(frame, rate) {
  const n = frame.length, lo = Math.floor(rate / MAX_HZ), hi = Math.min(n - 1, Math.ceil(rate / MIN_HZ))
  let e0 = 0
  for (let i = 0; i < n; i++) e0 += frame[i] * frame[i]
  if (!e0) return 0
  let best = 0, lag = 0
  for (let k = lo; k <= hi; k++) {
    let s = 0, e1 = 0
    for (let i = 0; i + k < n; i++) { s += frame[i] * frame[i + k]; e1 += frame[i + k] * frame[i + k] }
    const r = e1 ? s / Math.sqrt(e0 * e1) : 0
    if (r > best) { best = r; lag = k }
  }
  return best >= VOICED_MIN && lag ? rate / lag : 0
}

export function pitchOf(samples, rate) {
  const size = Math.round((rate * FRAME_MS) / 1000), hop = Math.round((rate * HOP_MS) / 1000)
  const frames = []
  let top = 0
  for (let at = 0; at + size <= (samples?.length ?? 0); at += hop) {
    const f = samples.subarray(at, at + size)
    let e = 0
    for (let i = 0; i < size; i++) e += f[i] * f[i]
    const rms = Math.sqrt(e / size)
    if (rms > top) top = rms
    frames.push({ f, rms })
  }
  const hz = frames.map(x => (x.rms >= top * QUIET_REL ? frameHz(x.f, rate) : 0))
  const voiced = hz.filter(Boolean)
  if (voiced.length < 5) return { medianHz: 0, endRatio: 1, voiced: frames.length ? voiced.length / frames.length : 0, frames: frames.length }
  const medianHz = median(voiced)
  const tail = voiced.slice(-Math.max(3, Math.round(END_MS / HOP_MS)))
  return { medianHz: Math.round(medianHz), endRatio: +(median(tail) / medianHz).toFixed(3), voiced: +(voiced.length / frames.length).toFixed(2), frames: frames.length }
}
