import { describe, it, expect } from 'vitest'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import DrillVoice from './DrillVoice.jsx'
import { MIKAFE_PARTS } from '../engine/mikafeParts.js'
import { DRILL_LINES } from '../../pitrace/drill/raceDrillLines.js'
import { DRILL_BLOCKS } from './useDrillVoice.js'

describe('редактор финала: озвучка «Репетиции заказа» единым списком', () => {
  const lines = { race_good_1: { text: 'отличное произношение', url: 'https://x/g1.mp3', duration: 1 }, drill_start: { text: DRILL_LINES[0].text, url: 'https://x/s.mp3', duration: 2 } }
  const out = renderToStaticMarkup(createElement(DrillVoice, { dialog: MIKAFE_PARTS, deps: { lines } }))
  it('пять блоков, у каждого свои кнопки; сверху — недостающее и «переозвучить всю репетицию»', () => {
    for (const [id] of DRILL_BLOCKS) expect(out, id).toContain(`data-testid="drill-block-${id}"`)
    expect(out).toContain('Озвучить недостающее'); expect(out).toContain('Переозвучить всю репетицию')
    expect(out.split('Переозвучить блок')).toHaveLength(DRILL_BLOCKS.length + 1); expect(out.split('Недостающее в блоке')).toHaveLength(DRILL_BLOCKS.length + 1)
  })
  it('каждая запись — строка с «послушать» и «переозвучить»: слова, вводные, фразы и все реплики Пита (и объявление этапа вопросов)', () => {
    for (const k of ['large', 'ru:как сказать большая', 'phrase:large please', ...DRILL_LINES.map(l => l.id)]) expect(out, k).toContain(`data-testid="drill-voice-row-${k}"`)
    expect(out).toContain('aria-label="Послушать: large"'); expect(out).toContain('как в кафе, тебя спрашивают')
    expect(out.split('пока звучит запись из игры')).toHaveLength(2) // только у копии «отличное произношение»: запись игры есть, своей ещё нет
  })
  it('диалог без репетиции — подсказка, как её добавить', () => { expect(renderToStaticMarkup(createElement(DrillVoice, { dialog: { ...MIKAFE_PARTS, drill: null } }))).toContain('репетиции нет') })
})
