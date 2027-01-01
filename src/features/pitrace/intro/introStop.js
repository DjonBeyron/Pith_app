// Ранняя остановка игры-знакомства (решение владельца 2026-12-31): новичка не мучают словами A2–B2, а того, кто не прошёл две ступени
// подряд, — следующими. Чистые функции; считают и движок игры (когда закончить), и итог (introOutcome.js) — правило одно.
// Ступени идут по порядку слов лесенки (levels — уровень каждого слова: 'A0' — «с нуля», 'A1' … 'B2'). Ступень проверяется, когда
// отвечено её последнее слово. known[i]: true — знает (верно с первой попытки), false — не знает (ошибся, промолчал, сказал «не знаю»).
// Правила (после ступени):
//  1) ступень «с нуля»: не знает ни одного слова (из двух и больше) — стоп: начинаем с нуля;
//  2) ступень A1 при сыгранной «с нуля»: на двух ступенях вместе не знает две трети слов и больше (4 из 6) — стоп;
//  3) любые две ступени подряд не взяты (знает не больше половины слов ступени: при трёх словах — 0 или 1) — стоп.
// → номер слова, ПОСЛЕ которого игра заканчивается, или null (играем до конца).
const taken = (ok, n) => ok * 2 > n

/** Ступени по порядку: [{ level, from, to (номер последнего слова) }] */
export function stepsOf(levels = []) {
  const out = []
  levels.forEach((level, i) => { const last = out.at(-1); if (last && last.level === level) last.to = i; else out.push({ level, from: i, to: i }) })
  return out
}

export function introStopAt(levels = [], known = []) {
  const steps = stepsOf(levels)
  let prevFailed = false
  for (const [k, s] of steps.entries()) {
    const n = s.to - s.from + 1, mine = Array.from({ length: n }, (_, j) => known[s.from + j])
    if (mine.some(v => v == null)) return null // ступень ещё не сыграна
    const ok = mine.filter(Boolean).length
    const last = k === steps.length - 1
    if (!last && s.level === 'A0' && n >= 2 && ok === 0) return s.to
    const zero = steps[k - 1]
    if (!last && s.level === 'A1' && zero?.level === 'A0') {
      const all = s.to - zero.from + 1, bad = all - known.slice(zero.from, s.to + 1).filter(Boolean).length
      if (bad * 3 >= all * 2) return s.to
    }
    const failed = !taken(ok, n)
    if (!last && failed && prevFailed) return s.to
    prevFailed = failed
  }
  return null
}

/** Последнее слово ступени (за ним проверяется правило): [true | false] по словам */
export const stepEnds = (levels = []) => levels.map((l, i) => i === levels.length - 1 || levels[i + 1] !== l)

// Счёт ответов по ходу ступени игры — для движка пилюль (useWordLanePills): события шага (miss / claim / fail) → «пора заканчивать».
// Состояние живёт по объекту ступени (пауза и «Продолжить» создают новую игру на той же ступени — счёт не теряется).
const trackers = new WeakMap()
export function introStopTracker(step) {
  if (!trackers.has(step)) trackers.set(step, { known: [], missed: new Set(), cut: false })
  const s = trackers.get(step), levels = step.introLevels ?? []
  return {
    /** events — события кадра; → true, когда после этих ответов игру пора заканчивать (один раз) */
    feed(events) {
      for (const e of events) {
        const i = e.rep?.idx
        if (i == null) continue
        if (e.type === 'miss') s.missed.add(i)
        else if (e.type === 'claim') s.known[i] = !s.missed.has(i)
        else if (e.type === 'fail') s.known[i] = false
      }
      if (s.cut) return false
      const at = introStopAt(levels, levels.map((_, i) => s.known[i] ?? null))
      if (at == null) return false
      s.cut = true
      return true
    },
  }
}
