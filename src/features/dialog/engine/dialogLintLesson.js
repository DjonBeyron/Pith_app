// Проверка репетиции перед сценой (dialog.lesson, формат — lesson/lessonScript.js) для линтера финала (dialogModel.validateDialog). Битая репетиция в плеере молча пропадает
// (lessonOf вернёт null — и чат не предложит порепетировать), поэтому здесь это ошибки. Правила свода: «Репетиция идёт по сцене и не длиннее её», «Репетиция: ключевая фраза модуля выделена».
// Чистая функция, без React; lesson/* не импортирует (тот же разбор полей, что у lessonOf, но с замечаниями).
import { tokenize } from '../../../shared/lib/speech/speechMatch.js'
import { linesOf } from './dialogLines.js'

const CYRILLIC = /[Ѐ-ӿ]/
const str = v => (typeof v === 'string' ? v.trim() : '')
const err = (path, text) => ({ level: 'error', path, text })
const warn = (path, text) => ({ level: 'warn', path, text })
const inside = (tokens, seq) => { if (!seq.length) return false; for (let i = 0; i + seq.length <= tokens.length; i++) if (seq.every((w, k) => tokens[i + k] === w)) return true; return false }
const MIA_TURN = ['ask', 'reprompt', 'rephrase', 'choices', 'giveUp', 'pick'], MIA_INTENT = ['react', 'recast', 'nearRecast', 'nearPrompt', 'confirm']

/** Все реплики собеседника в сцене (первый визит) — списками слов */
export function sceneLines(d) {
  const out = []
  for (const t of d.turns ?? []) {
    for (const f of MIA_TURN) for (const l of linesOf(t?.[f])) out.push(tokenize(l.text))
    for (const it of t?.intents ?? []) for (const f of MIA_INTENT) for (const l of linesOf(it?.[f])) out.push(tokenize(l.text))
  }
  return out
}

/** @returns {{ level, path, text }[]} замечания к dialog.lesson; репетиции нет (поля нет / null) — пусто */
export function lintLesson(d) {
  const L = d?.lesson
  if (L == null) return []
  if (typeof L !== 'object' || Array.isArray(L)) return [err('lesson', 'репетиция (lesson) должна быть объектом { steps: [...] } — сейчас она не сыграет')]
  if (!Array.isArray(L.steps) || !L.steps.length) return [err('lesson.steps', 'в репетиции нет шагов (steps — непустой список) — в плеере она молча пропадёт; уберите lesson или добавьте шаги')]
  const p = []
  const mia = sceneLines(d)
  const ru = (path, text, what) => { if (CYRILLIC.test(String(text ?? ''))) p.push(err(path, `русский в английском поле (${what}): «${text}»`)) }
  const key = str(L.key)
  ru('lesson.key', key, 'ключевая фраза')
  if (key && !inside(tokenize(d?.target?.phrase), tokenize(key))) p.push(err('lesson.key', `ключевая фраза репетиции «${key}» не входит в целевую фразу модуля «${d?.target?.phrase ?? ''}»`))
  for (const w of Array.isArray(L.moduleWords) ? L.moduleWords : []) ru('lesson.moduleWords', w, 'слово модуля')
  L.steps.forEach((s, i) => {
    const at = `lesson.steps[${i}]`, name = str(s?.id) || `шаг ${i + 1}`
    if (!s || typeof s !== 'object') { p.push(err(at, 'шаг репетиции должен быть объектом')); return }
    const pills = (Array.isArray(s.pills) ? s.pills : []).filter(x => str(x?.en))
    if (!pills.length) p.push(err(`${at}.pills`, `шаг «${name}»: нет пилюль (pills: [{ en, ru }]) — ожидаемых ответов ученика; такой шаг в плеере пропадёт`))
    pills.forEach((x, k) => { ru(`${at}.pills[${k}].en`, x.en, 'пилюля'); if (!str(x.ru)) p.push(warn(`${at}.pills[${k}]`, `шаг «${name}»: у пилюли «${x.en}» нет перевода (ru)`)) })
    for (const pair of Array.isArray(s.pairs) ? s.pairs : []) ru(`${at}.pairs`, Array.isArray(pair) ? pair[0] : pair?.en, 'слово пары')
    for (const [f, level] of [['ask', err], ['reply', warn]]) {
      const text = str(s[f]?.text)
      if (!text) continue
      ru(`${at}.${f}`, text, f === 'ask' ? 'фраза собеседника' : 'ответ собеседника')
      if (s[f].silent || CYRILLIC.test(text)) continue // silent — фраза, которую Пит называет сам (начало конструкции «I'm trying to…»): в сцене её может не быть
      const words = tokenize(text)
      if (words.length && !mia.some(line => inside(line, words))) p.push(level(`${at}.${f}`, `шаг «${name}»: фразы «${text}» нет среди реплик собеседника в сцене — репетиция идёт по сцене слово в слово`))
    }
  })
  return p
}
