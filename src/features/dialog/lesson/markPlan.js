// Выделение слов в репетиции (владелец 2026-12-21): на фразу (и на каждую пилюлю) — РОВНО ОДНО выделенное слово или связка одним акцентным цветом, остальное — дефолтный цвет; в переводе —
// соответствующее русское слово приглушённым оттенком того же цвета, остальной перевод тусклее. Чистые функции, без React.
// Кандидаты — пары [английское, русское] шага (pairs в данных урока, mikafeLesson.js). План выбора считается заранее на весь урок (planMarks): слова модуля (lesson.moduleWords) — первый приоритет,
// слабые слова из «Моей памяти» (weak) — второй, остальные — третий; выделенное раньше уступает любому другому кандидату (по всей репетиции), нет других — повторяется (в одном наборе пилюль — никогда). Фразы короче трёх слов не выделяются.
const norm = s => String(s ?? '').toLowerCase().replace(/[\u2019\u2018\u02bc`]/g, "'")
const wordsOf = s => norm(s).split(/[^\p{L}\p{N}']+/u).filter(Boolean)
const esc = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
const NOISE = new Set(['a', 'an', 'the', 'or', 'and', 'for', 'you', 'i', 'it', 'to', 'of', 'in', 'some', 'then']) // служебные слова: как содержательные выбираются в последнюю очередь

/** Ключ фразы в плане: текст без регистра, лишних пробелов и вида апострофа */
export const markKey = text => norm(text).replace(/\s+/g, ' ').trim()

/** Сырые пары из данных → [[en, ru]] без пустых и кривых */
export const pairsOf = raw => (Array.isArray(raw) ? raw : []).map(p => (Array.isArray(p) ? [String(p[0] ?? '').trim(), String(p[1] ?? '').trim()] : null)).filter(p => p && p[0] && p[1])

/** Первое вхождение слова/связки в тексте целыми словами (регистр и вид апострофа не важны; знаки между словами связки не мешают) → { start, end } | null */
export function markRange(text, phrase) {
  const w = wordsOf(phrase)
  if (!w.length) return null
  const m = new RegExp(`(?<![\\p{L}\\p{N}'])${w.map(esc).join("[^\\p{L}\\p{N}']+")}(?![\\p{L}\\p{N}'])`, 'iu').exec(norm(text))
  return m ? { start: m.index, end: m.index + m[0].length } : null
}

/** Текст → куски [{ text, mark }]: выделено только первое вхождение phrase (склейка текста без потерь) */
export function markText(text, phrase) {
  const src = String(text ?? ''), r = phrase ? markRange(src, phrase) : null
  if (!r) return [{ text: src, mark: false }]
  return [r.start && { text: src.slice(0, r.start), mark: false }, { text: src.slice(r.start, r.end), mark: true }, r.end < src.length && { text: src.slice(r.end), mark: false }].filter(Boolean)
}

/** Слова фразы сверху (токены) → [true | false]: входит в выделенную связку (первая подряд идущая группа слов) */
export function tokenMark(tokens, phrase) {
  const w = wordsOf(phrase), t = tokens.map(x => wordsOf(x).join(' ')), out = tokens.map(() => false)
  if (!w.length) return out
  for (let i = 0; i + w.length <= t.length; i += 1) if (w.every((x, j) => t[i + j] === x)) { for (let j = 0; j < w.length; j += 1) out[i + j] = true; break }
  return out
}

/** Урок → единицы по порядку показа: фраза сверху, пилюли (set — номер шага: пилюли одного набора), ответ собеседника ({ text, ru, pairs, set }); скрытая быстрая фраза не показывается — в плане её нет */
function unitsOf(lesson) {
  const out = []
  for (const s of lesson.steps ?? []) {
    const pairs = s.pairs ?? []
    if (s.ask && !s.ask.hidden) out.push({ text: s.ask.text, ru: s.ask.ru, pairs })
    for (const p of s.pills ?? []) out.push({ text: p.en, ru: p.ru, pairs, set: s })
    if (s.reply) out.push({ text: s.reply.text, ru: s.reply.ru, pairs })
  }
  return out
}

export const MARK_MIN_WORDS = 3 // выделение — от трёх слов в фразе (владелец 2026-12-21): в «Small, please» его нет

/**
 * План выделений на весь урок: Map ключ фразы (markKey) → [en, ru] выбранной пары. Детерминированно. Фраза до MARK_MIN_WORDS слов — без выделения (ни в английском, ни в переводе).
 * Порядок выбора: сначала слова, которых в репетиции ещё не выделяли (ЛЮБОГО уровня), потом уровень (1 — слово модуля, 2 — слабое слово из памяти, 3 — прочее), есть ли русское слово в переводе,
 * содержательность, длина. Выделенное раньше повторяется, только если в фразе нет других кандидатов; в одном наборе пилюль одно слово не выделяется дважды никогда (нет кандидата — пилюля без выделения).
 * Фраза модуля (lesson.phrases) в тексте — выделяется она, всегда (в обход правил выше).
 * weak — слова из «Моей памяти», ещё не окрепшие (необязательно; нет данных — пусто).
 */
export function planMarks(lesson, { weak = [] } = {}) {
  const mod = new Set((lesson.moduleWords ?? []).flatMap(wordsOf)), wk = new Set(weak.flatMap(wordsOf))
  const used = new Set(), plan = new Map(), inSet = new Map()
  const phrases = lesson.phrases ?? [], allPairs = (lesson.steps ?? []).flatMap(s => s.pairs ?? [])
  for (const u of unitsOf(lesson)) {
    const key = markKey(u.text)
    if (!key || plan.has(key)) continue
    const own = phrases.find(x => markRange(u.text, x)) // фраза модуля — зелёная в каждом примере: вне очереди, без запрета повторов и порога длины (владелец 2026-12-25)
    if (own) {
      const pair = [...u.pairs, ...allPairs].find(p => phrases.includes(markKey(p[0])) && markKey(p[0]).replace(/\bi am\b/, "i'm") === own.replace(/\bi am\b/, "i'm"))
      plan.set(key, [pair && markRange(u.text, pair[0]) ? pair[0] : own, pair?.[1] ?? ''])
      used.add(own)
      continue
    }
    if (wordsOf(u.text).length < MARK_MIN_WORDS) continue
    const taken = u.set ? (inSet.get(u.set) ?? inSet.set(u.set, new Set()).get(u.set)) : null
    const rows = u.pairs.map((p, i) => ({ p, i })).filter(({ p }) => markRange(u.text, p[0]) && !taken?.has(markKey(p[0])))
    if (!rows.length) continue
    const score = ({ p, i }) => {
      const w = wordsOf(p[0])
      return [used.has(markKey(p[0])) ? 1 : 0, w.some(x => mod.has(x)) ? 1 : w.some(x => wk.has(x)) ? 2 : 3, u.ru && markRange(u.ru, p[1]) ? 0 : 1, w.every(x => NOISE.has(x)) ? 1 : 0, -p[0].length, i]
    }
    const cmp = (a, b) => { const x = score(a), y = score(b); for (let k = 0; k < x.length; k += 1) if (x[k] !== y[k]) return x[k] - y[k]; return 0 }
    const best = rows.sort(cmp)[0].p
    plan.set(key, best)
    used.add(markKey(best[0]))
    taken?.add(markKey(best[0]))
  }
  return plan
}
