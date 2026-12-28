// Всё, что экран предлагает СКАЗАТЬ (эталоны ответов, их другие формы, пилюли после заминки), разбор обязан принять ровно как этот ответ — на каждом ходу каждого диалога.
import { describe, it, expect } from 'vitest'
import { judgeTurn } from '../engine/dialogJudge.js'
import { nudgeOptions } from '../engine/dialogNudge.js'
import { isParts } from '../engine/dialogParts.js'
import { keyLetters } from '../ui/dialogKeyLetters.js'
import { SAMPLES } from './walk.samples.js'

const moves = it => JSON.stringify([!!it.retry, it.next ?? null, it.counter ?? null, it.buy ?? null, !!it.target])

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
  // клавиатура ответа зажигает только буквы подсказок хода (как DialogScreen): цель хода и пилюли целиком обязаны набираться
  it.each(SAMPLES)('%s: главный ответ хода набирается на клавиатуре', (name, dialog) => {
    const bad = []
    for (const turn of dialog.turns) {
      const items = nudgeOptions(turn, isParts(dialog), dialog.lesson)?.items ?? null
      const lit = keyLetters(items?.map(o => o.full ?? o.text))
      const must = [...(turn.intents ?? []).filter(i => i.target && i.ideal).map(i => i.ideal), ...(items ?? []).filter(o => !o.stem).map(o => o.full ?? o.text).filter(t => !/…|___/.test(t))]
      for (const text of must) {
        const dark = [...new Set(text.toLowerCase().replace(/[^a-z0-9]/g, ''))].filter(c => !lit.includes(c))
        if (dark.length) bad.push(`${turn.id}: «${text}» — не горят ${dark.join('')}`)
      }
    }
    expect(bad).toEqual([])
  })
})
