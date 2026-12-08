import { describe, it, expect } from 'vitest'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import DrillLinesRow from './DrillLinesRow.jsx'
import DrillVoice from './DrillVoice.jsx'
import { MIKAFE_PARTS } from '../engine/mikafeParts.js'
import { DRILL_LINES } from '../../pitrace/drill/raceDrillLines.js'

describe('редактор финала: реплики Пита в «Репетиции заказа»', () => {
  it('видны все свои реплики, включая объявление этапа вопросов; неозвученная копия помечена «пока звучит запись из игры»', () => {
    const lines = { race_good_1: { text: 'отличное произношение', url: 'https://x/g1.mp3', duration: 1 }, drill_start: { text: DRILL_LINES[0].text, url: 'https://x/s.mp3', duration: 2 } }
    const out = renderToStaticMarkup(createElement(DrillLinesRow, { dialog: MIKAFE_PARTS, deps: { lines } }))
    for (const l of DRILL_LINES) expect(out, l.id).toContain(`data-testid="drill-line-${l.id}"`)
    expect(out).toContain('как в кафе, тебя спрашивают'); expect(out).toContain(`1 из ${DRILL_LINES.length} озвучено`)
    expect(out.split('пока звучит запись из игры')).toHaveLength(2) // только у drill_good_1: запись игры есть, своей ещё нет
    expect(out).toContain(`Озвучить все недостающие (${DRILL_LINES.length - 1})`)
  })
  it('диалог без репетиции — блока нет', () => { expect(renderToStaticMarkup(createElement(DrillLinesRow, { dialog: { ...MIKAFE_PARTS, drill: null }, deps: { lines: {} } }))).toBe('') })
  it('вся репетиция: общая кнопка, у каждой записи слов и фраз — «слушать» и своя кнопка озвучки', () => {
    const out = renderToStaticMarkup(createElement(DrillVoice, { dialog: MIKAFE_PARTS }))
    expect(out).toContain('Озвучить всю репетицию'); expect(out).toContain('Озвучить недостающие'); expect(out).toContain('Переозвучить всё')
    for (const k of ['large', 'ru:как сказать большая', 'phrase:large please']) expect(out, k).toContain(`data-testid="drill-voice-row-${k}"`)
    expect(out).toContain('aria-label="Слушать: large"')
  })
})
