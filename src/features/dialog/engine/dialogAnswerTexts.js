// Всё, что ход принимает словами, — для клавиатуры ответа (ui/dialogKeyLetters.js): эталоны, другие формы, шаблоны и подстановки КАЖДОГО ответа (и скрытых из пилюль,
// hint: false), сами пилюли, а где Мия может переспросить «…, right?» (режим частей) — yes / no. Открытый ответ («I'm trying to **») — набирают что угодно: null = все буквы.
import { asList } from './dialogLines.js'
import { nudgeOptions } from './dialogNudge.js'

export function answerTexts(turn, parts = false, lesson = null) {
  const intents = turn?.intents ?? []
  if (intents.some(it => asList(it.say).some(src => String(src).includes('*')))) return null
  const own = intents.flatMap(it => [it.ideal, ...(it.also ?? []), ...(it.fillers ?? []), ...asList(it.say).map(src => String(src).replace(/[()|?]/g, ' '))])
  const pills = (nudgeOptions(turn, parts, lesson)?.items ?? []).map(o => o.full ?? o.text).filter(t => !/…|___/.test(t))
  return [...own, ...pills, ...(parts ? ['yes', 'no'] : [])].filter(Boolean).map(String)
}
