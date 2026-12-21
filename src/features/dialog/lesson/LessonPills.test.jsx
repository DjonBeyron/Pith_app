import { describe, it, expect } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import LessonPills from './LessonPills.jsx'

const pills = [{ en: 'A pizza, please', ru: 'пиццу, пожалуйста', fill: 1, s: 'done' }, { en: 'One pizza, please', ru: 'одну пиццу, пожалуйста', fill: 0, s: '' }]
const marks = new Map([['a pizza, please', ['please', 'пожалуйста']]])

describe('пилюли: подписи перевода', () => {
  it('закрытый перевод: подписи скрыты у текущих И у уезжающих (old) пилюль, в любом состоянии (done тоже)', () => {
    for (const old of [false, true]) {
      const html = renderToStaticMarkup(<LessonPills pills={pills} old={old} trOpen={false} marks={marks} />)
      expect(html, `old=${old}`).toContain('data-tr="off"')
    }
  })
  it('открытый перевод: атрибута нет; выделение только цветом, без подчёркивания в разметке', () => {
    const html = renderToStaticMarkup(<LessonPills pills={pills} trOpen marks={marks} />)
    expect(html).not.toContain('data-tr=')
    expect(html).toContain('plsnMk')
  })
})
