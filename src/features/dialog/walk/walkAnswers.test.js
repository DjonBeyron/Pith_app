// Всё, что экран предлагает СКАЗАТЬ (эталоны ответов, их другие формы, пилюли после заминки), разбор обязан принять ровно как этот ответ — на каждом ходу каждого диалога.
import { describe, it, expect } from 'vitest'
import { judgeTurn } from '../engine/dialogJudge.js'
import { nudgeOptions } from '../engine/dialogNudge.js'
import { isParts } from '../engine/dialogParts.js'
import { keyLetters } from '../ui/dialogKeyLetters.js'
import { answerTexts } from '../engine/dialogAnswerTexts.js'
import { sampleOf } from '../engine/dialogParts.js'
import { turnTarget } from '../engine/dialogHints.js'
import { asList } from '../engine/dialogLines.js'
import { SAMPLES } from './walk.samples.js'

const moves = it => JSON.stringify([!!it.retry, it.next ?? null, it.counter ?? null, it.buy ?? null, !!it.target])

/** Самая длинная форма каждого шаблона: необязательные слова на месте, из «a|b» — каждый вариант */
const spoken = say => asList(say).flatMap(src => {
  let out = [String(src)]
  for (;;) {
    const m = out[0].match(/\(([^()]*)\)\??/)
    if (!m) return out.map(t => t.replace(/\*+/g, ' '))
    out = out.flatMap(t => { const g = t.match(/\(([^()]*)\)\??/); return g[1].split('|').map(o => t.replace(g[0], o)) })
  }
})

describe('предложенное ученику принимается', () => {
  it.each(SAMPLES)('%s: эталоны и другие формы ответов', (name, dialog) => {
    const bad = []
    for (const turn of dialog.turns) {
      for (const it of turn.intents ?? []) {
        for (const text of [it.ideal, ...(it.also ?? [])].filter(Boolean)) {
          const got = judgeTurn(turn, text)
          if (got.kind !== 'intent' || (got.intent.id !== it.id && moves(got.intent) !== moves(it))) bad.push(`${turn.id}/${it.id}: «${text}» → ${got.kind} ${got.intent?.id ?? got.side ?? ''}`)
        }
      }
    }
    expect(bad).toEqual([])
  })
  it.each(SAMPLES)('%s: пилюли хода ведут дальше', (name, dialog) => {
    const bad = []
    for (const turn of dialog.turns) {
      for (const o of nudgeOptions(turn, isParts(dialog), dialog.lesson)?.items ?? []) {
        const text = o.full ?? o.text
        if (o.stem || text.includes('…') || text.includes('___') || turn.nudge) continue // начало фразы и свой текст автора — не готовый ответ
        const got = judgeTurn(turn, text)
        if (got.kind !== 'intent' || got.intent.retry) bad.push(`${turn.id}: пилюля «${text}» → ${got.kind} ${got.intent?.id ?? got.side ?? ''}`)
      }
    }
    expect(bad).toEqual([])
  })
  // клавиатура ответа зажигает буквы всех принимаемых ответов хода (как DialogScreen): любой из них набирается целиком
  it.each(SAMPLES)('%s: каждый принимаемый ответ хода набирается на клавиатуре', (name, dialog) => {
    const bad = []
    for (const turn of dialog.turns) {
      const lit = keyLetters(answerTexts(turn, isParts(dialog), dialog.lesson))
      const pills = (nudgeOptions(turn, isParts(dialog), dialog.lesson)?.items ?? []).filter(o => !o.stem).map(o => o.full ?? o.text).filter(t => !/…|___/.test(t))
      const must = [...(turn.intents ?? []).flatMap(i => [sampleOf(i), ...(i.also ?? []), ...spoken(i.say)]), ...(turnTarget(turn) ? [turnTarget(turn)] : []), ...pills]
      for (const text of must) {
        const dark = [...new Set(text.toLowerCase().replace(/…|___/g, '').replace(/[^a-z0-9]/g, ''))].filter(c => !lit.includes(c))
        if (dark.length) bad.push(`${turn.id}: «${text}» — не горят ${dark.join('')}`)
      }
    }
    expect(bad).toEqual([])
  })
})
