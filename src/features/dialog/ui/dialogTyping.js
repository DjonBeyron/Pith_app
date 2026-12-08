// Текст реплики Мии печатается СИНХРОННО с её голосом (владелец 2026-12-01): слова проявляются в момент, когда их произносит озвучка. Тайминги слов дал ElevenLabs
// (dialog.voice[..].words: [{ word, start, end }] в секундах). Облачко занимает место сразу (непроявленные слова невидимы, не отсутствуют): размер не прыгает. Чистые функции.

/** Слова реплики для показа: по пробелам, знаки остаются при слове («Hi!») */
export const tokensOf = text => String(text ?? '').split(/\s+/).filter(Boolean)

const letters = s => Math.max(1, String(s ?? '').replace(/[^\p{L}\p{N}]/gu, '').length)

/**
 * Тайминги слов озвучки есть, но слов другое число, чем на экране: буквы реплики раскладываются вдоль букв озвученных слов (у каждого своё время) — слово экрана
 * проявляется там, где в звуке идёт его доля букв. Так паузы и темп голоса сохраняются. → [мс] | null (таймингов нет)
 */
export function alignStarts(tokens, words) {
  const timed = Array.isArray(words) ? words.filter(w => typeof w?.start === 'number' && typeof w?.end === 'number' && w.end >= w.start) : []
  if (!timed.length || !tokens.length) return null
  const spans = []; let c = 0
  for (const w of timed) { const n = letters(w.word); spans.push({ c0: c, c1: c + n, t0: w.start, t1: w.end }); c += n }
  const total = tokens.reduce((n, t) => n + letters(t), 0)
  let acc = 0, k = 0
  return tokens.map(t => {
    const pos = (acc / total) * c; acc += letters(t)
    while (k < spans.length - 1 && pos >= spans[k].c1 - 1e-9) k++
    const s = spans[k]
    return Math.max(0, Math.round((s.t0 + ((pos - s.c0) / (s.c1 - s.c0)) * (s.t1 - s.t0)) * 1000))
  })
}

/** Сколько слов уже прозвучало к моменту ms звука (starts — по возрастанию); lead — слово проявляется чуть раньше своего звука */
export const shownAt = (starts, ms, lead = 40) => { let n = 0; while (n < starts.length && starts[n] <= ms + lead) n++; return n }

/**
 * Когда (мс от начала звука) проявляется каждое слово. Тайминги ElevenLabs по одному на слово — берём их; число слов не сошлось (разбил «I'm»…) — равномерно по длине
 * слов на всю длительность; ни таймингов, ни длительности — null (показать всё сразу).
 */
export function tokenStarts(tokens, words, durationSec = null) {
  if (!tokens.length) return []
  if (Array.isArray(words) && words.length === tokens.length && words.every(w => typeof w?.start === 'number')) return words.map(w => Math.max(0, Math.round(w.start * 1000)))
  const byLetters = alignStarts(tokens, words) // число слов не сошлось (распознаватель разбил «Mikafe» на два, свой текст диктора): по буквам вдоль настоящих таймингов
  if (byLetters) return byLetters
  const total = tokens.reduce((n, t) => n + t.length, 0)
  const dur = typeof durationSec === 'number' && durationSec > 0 ? durationSec : Array.isArray(words) && words.length ? words.at(-1)?.end : null
  if (!dur || !total) return null
  let acc = 0
  return tokens.map(t => { const at = Math.round((acc / total) * dur * 1000 * 0.92); acc += t.length; return at })
}
