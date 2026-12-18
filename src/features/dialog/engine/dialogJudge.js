// Оценка ответа ученика на один ход диалога — «слои понимания» без ИИ:
//   1) ответ подходит под шаблон одного из интентов хода (целевой — строго, остальные — с допуском опечаток);
//   2) боковая реплика из общего банка («sorry?», «yes», «I don't know», «Pit help»);
//   3) «почти» — целевая фраза с неверной формой («I'm try to…»);
//   4) тишина / непонятно.
// Мелкие слова (артикли) НЕ ломают ответ: шаблон автора принимает оба варианта, а пропуск артикля только записывается (articleOmitted) — решать,
// говорить ли о нём, будет Пит ПОСЛЕ сцены. Чистые функции, без React.
import { tokenize, matchPhrase } from '../../../shared/lib/speech/speechMatch.js'
import { matchPattern } from '../../../shared/lib/speech/sayPattern.js'
import { asList } from './dialogLines.js'

export const NEAR_RATIO = 0.5 // доля слов целевой фразы, с которой ответ считается «почти»
export const ARTICLES = new Set(['a', 'an', 'the'])

/** Общий банк боковых реплик: ключ → шаблоны. Нужен и словарю Vosk (иначе движок «втиснет» такую реплику в целевую фразу) */
export const SIDE_BANK = {
  repeat: ['sorry (what)?', 'what', 'pardon', '(can you)? (say|repeat) (that|it) again (please)?', 'again (please)?', 'one more time (please)?', '(slowly|slower) (please)?'],
  help: ['pit help', 'pit (please)? help (me)?', 'help (me)?', 'i need help'],
  unsure: ['i do not know', 'i am not sure', 'hmm', 'let me think', 'one moment'],
  yes: ['yes', 'yeah', 'yep', 'sure', 'okay'],
  no: ['no', 'nope'],
  thanks: ['thanks', 'thank you (very much)?'],
}

const hasWords = text => tokenize(text).length > 0

/** Артикли эталона (ideal), которых нет в услышанном: ['a'] — «pizza please» вместо «a pizza please» */
export function omittedArticles(ideal, heard) {
  if (!ideal) return []
  const said = tokenize(heard)
  return [...new Set(tokenize(ideal).filter(w => ARTICLES.has(w) && !said.includes(w)))]
}

/** Распознаватель глотает «I» в «I'm» (журнал владельца 2026-12-10: сказано «No thanks, I'm trying to save money», услышано «no thanks am trying to save money» — ответ не засчитан):
 *  одиночное «am» без «i» перед ним читаем как «i'm». Вторая попытка сверки — только если с услышанным как есть ничего не совпало */
export const fixHeard = heard => String(heard ?? '').replace(/(^|[^a-z'])(?<!\bi )am\b/gi, (m, pre) => `${pre}i'm`)

/** Запинка в начале («a one pizza please», «uh small please» — журнал владельца 2026-12-18: верный ответ не засчитан): услышанное без первого слова-запинки; не запинка — null */
const LEAD = new Set(['a', 'uh', 'um', 'er', 'ah', 'oh', 'eh', 'hm', 'hmm', 'well', 'so', 'and', 'the'])
export function dropLead(heard) {
  const m = String(heard ?? '').trim().match(/^([a-z']+)[\s,.!?]+(\S.*)$/i)
  return m && LEAD.has(m[1].toLowerCase()) ? m[2] : null
}

function matchIntent(intent, heard) {
  const exact = !!intent.target
  return asList(intent.say).some(src => matchPattern(src, heard, { exact }).passed)
}

function sideKind(heard) {
  return Object.keys(SIDE_BANK).find(key => SIDE_BANK[key].some(src => matchPattern(src, heard).passed)) ?? null
}

/** «Почти»: ответ не подошёл ни под один шаблон, но целевая фраза в нём узнаётся (неверная форма слова) */
function nearTarget(turn, heard) {
  let best = null
  for (const it of turn.intents ?? []) {
    if (!it.target || !it.ideal) continue
    const r = matchPhrase(it.ideal, heard)
    if (r.ratio >= NEAR_RATIO && (!best || r.ratio > best.ratio)) best = { intent: it, ratio: r.ratio, missed: r.missed, extra: r.extra }
  }
  return best
}

/**
 * @returns {{ kind: 'intent'|'side'|'near'|'silence'|'none', heard: string, intent?: object, side?: string, articleOmitted?: string[], near?: object }}
 */
export function judgeTurn(turn, heard) {
  const text = String(heard ?? '')
  if (!hasWords(text)) return { kind: 'silence', heard: text }
  let intent = (turn.intents ?? []).find(it => matchIntent(it, text))
  if (!intent) { const fixed = fixHeard(text); if (fixed !== text) intent = (turn.intents ?? []).find(it => matchIntent(it, fixed)) }
  if (!intent) { const cut = dropLead(text); if (cut) intent = (turn.intents ?? []).find(it => matchIntent(it, cut)) ?? (fixHeard(cut) !== cut ? (turn.intents ?? []).find(it => matchIntent(it, fixHeard(cut))) : undefined) }
  if (intent) return { kind: 'intent', heard: text, intent, articleOmitted: omittedArticles(intent.ideal, text) }
  const side = sideKind(text)
  if (side) return { kind: 'side', heard: text, side }
  const near = nearTarget(turn, text)
  if (near) return { kind: 'near', heard: text, intent: near.intent, near }
  return { kind: 'none', heard: text }
}
