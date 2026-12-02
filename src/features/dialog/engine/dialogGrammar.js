// Закрытый словарь Vosk на ОДИН ход диалога: допустимые ответы всех интентов хода + боковой банк («sorry», «Pit help»…) + ошибочные формы целевой
// фразы («I'm try to…»), чтобы движок не «исправлял» их в верную. Результат подаётся как `data.grammar` в существующий конвейер «Сказать фразу»
// (buildSayGrammar сам добавит [unk] и сокращённые формы). open: true — в ходе есть шаблон с `*`/`**` без заполнителей → системное распознавание.
// Чистые функции, без React.
import { phraseForms } from '../../../shared/lib/speech/speechMatch.js'
import { sayGrammarPhrases } from '../../../shared/lib/vosk/sayVoskGrammar.js'
import { expandPattern } from './dialogPattern.js'
import { SIDE_BANK } from './dialogJudge.js'
import { asList } from './dialogLines.js'

/** @returns {{ grammar: string[], open: boolean }} */
export function turnGrammar(turn, { side = true } = {}) {
  const out = new Set()
  let open = false
  const add = phrase => phraseForms(phrase).forEach(f => out.add(f))
  for (const it of turn.intents ?? []) {
    for (const src of asList(it.say)) {
      const r = expandPattern(src, { fillers: it.fillers })
      open ||= r.open
      r.phrases.forEach(add)
    }
    // целевая фраза: рядом кладём её ошибочные формы
    if (it.target && it.ideal) sayGrammarPhrases({ phrase: it.ideal }).forEach(p => out.add(p))
  }
  if (side) {
    for (const list of Object.values(SIDE_BANK)) {
      for (const src of list) expandPattern(src).phrases.forEach(add)
    }
  }
  return { grammar: [...out], open }
}
