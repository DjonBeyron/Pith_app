// Снимок видимых текстов образцов «Микафе» (и сохранённой копии старого формата): снят до переноса текстов в данные — после него они обязаны быть теми же
import { describe, it, expect } from 'vitest'
import { introMessages, outroMessages, goMessage, goLabel, departLabel, chatVoiceLines, backMessage } from '../ui/dialogChatText.js'
import { lessonText } from '../data/dialogNames.js'
import { buildStats } from '../ui/dialogStats.js'
import { starsInfo } from '../engine/dialogStars.js'
import { briefSteps } from '../engine/dialogBrief.js'
import { visitDialog } from '../revisit/dialogRevisit.js'
import { MIKAFE_PARTS } from '../engine/mikafeParts.js'
import { MIKAFE } from '../engine/mikafeSample.js'
import * as easy from '../engine/mikafeEasy.js'

const EASY = Object.values(easy).find(v => v?.format === 'pit-dialog')
/** Как выглядела копия, сохранённая в уроке до переноса: новых полей нет */
const oldCopy = d => {
  const c = structuredClone(d)
  delete c.texts; delete c.scene.pickup; delete c.scene.names
  if (c.wish) { delete c.wish.misses; delete c.wish.item; delete c.wish.doneExtra; if (!c.wish.intents) delete c.wish }
  c.outro = { wishDone: 'прежний текст', wishMissed: 'прежний текст' } // в старой копии эти строки лежали без дела: текст о пицце собирался в коде
  if (c.revisit) { delete c.revisit.wish; delete c.revisit.outro }
  return c
}
const GOTS = [['pizza', 'large', 'both'], ['pizza', 'large', 'half-yes', 'dessert-yes'], ['pizza', 'small', 'cheese', 'half-no'], ['pizza', 'large', 'pepperoni'], ['pizza', 'small', 'both', 'drink-yes', 'salad-yes'], []]
const texts = list => list.map(m => (m.kind === 'report' ? { kind: m.kind, title: m.data.title } : { kind: m.kind, text: m.text, title: m.title, lines: m.lines }))

function shot(dialog) {
  const lt = lessonText(dialog)
  return {
    intro: texts(introMessages(dialog, { ticket: true })), go: [goMessage(dialog), goLabel(dialog), departLabel(dialog)], voice: chatVoiceLines(dialog), back: backMessage(dialog).text, lesson: { ...lt },
    brief: GOTS.map(got => briefSteps(dialog, got, 'bye', true, true)),
    outro: GOTS.flatMap((got, i) => [true, false].map(done => {
      const summary = { got, stars: starsInfo({ done, got, sampled: i % 2 ? ['a'] : [], assisted: [], targetHits: [] }, dialog), lights: { used: 0 }, targetHits: [], assisted: [], omitted: [] }
      return texts(outroMessages({ stats: buildStats([], summary, dialog), summary, dialog }))
    })),
  }
}

describe('образцы «Микафе»: тексты не изменились', () => {
  for (const [name, d] of [['parts', MIKAFE_PARTS], ['sample', MIKAFE], ['easy', EASY]]) {
    if (!d) continue
    it(name, () => expect(shot(d)).toMatchSnapshot())
    it(`${name}: сохранённая копия старого формата`, () => expect(shot(oldCopy(d))).toEqual(shot(d)))
  }
  it('третий визит', () => expect(texts(introMessages(visitDialog(MIKAFE_PARTS, 3)))).toMatchSnapshot())
  it('второй визит: вступление', () => expect(texts(introMessages(visitDialog(MIKAFE, 2)))).toMatchSnapshot())
})
