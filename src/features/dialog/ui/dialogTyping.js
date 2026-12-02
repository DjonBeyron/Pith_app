// Текст реплики Мии печатается СИНХРОННО с её голосом (владелец 2026-12-01): слова проявляются в момент, когда их произносит озвучка. Тайминги слов дал ElevenLabs
// (dialog.voice[..].words: [{ word, start, end }] в секундах). Облачко занимает место сразу (непроявленные слова невидимы, не отсутствуют): размер не прыгает. Чистые функции.

/** Слова реплики для показа: по пробелам, знаки остаются при слове («Hi!») */
export const tokensOf = text => String(text ?? '').split(/\s+/).filter(Boolean)

/**
 * Когда (мс от начала звука) проявляется каждое слово. Тайминги ElevenLabs по одному на слово — берём их; число слов не сошлось (разбил «I'm»…) — равномерно по длине
 * слов на всю длительность; ни таймингов, ни длительности — null (показать всё сразу).
 */
export function tokenStarts(tokens, words, durationSec = null) {
  if (!tokens.length) return []
  if (Array.isArray(words) && words.length === tokens.length && words.every(w => typeof w?.start === 'number')) return words.map(w => Math.max(0, Math.round(w.start * 1000)))
  const total = tokens.reduce((n, t) => n + t.length, 0)
  const dur = typeof durationSec === 'number' && durationSec > 0 ? durationSec : Array.isArray(words) && words.length ? words.at(-1)?.end : null
  if (!dur || !total) return null
  let acc = 0
  return tokens.map(t => { const at = Math.round((acc / total) * dur * 1000 * 0.92); acc += t.length; return at })
}
