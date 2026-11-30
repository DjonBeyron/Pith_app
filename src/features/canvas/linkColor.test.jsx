import { describe, it, expect, beforeEach } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import CanvasConnections from './CanvasConnections.jsx'
import NodeCorrectWrongTriggers from './NodeCorrectWrongTriggers.jsx'
import LinkColorPalette from './LinkColorPicker.jsx'
import { exportLesson } from './lesson-io/exportLesson.js'
import { importLesson } from './lesson-io/importLesson.js'
import { syncTriggers } from './nodeVariants.js'
import { setSayExit } from '../../shared/lib/speech/sayTriggers.js'
import { LINK_COLORS } from './canvasLineStyle.js'
import {
  validColor, keepColor, setTriggerColor, setAllTriggerColors, LINK_PALETTE,
} from '../../shared/lib/triggerColor.js'

beforeEach(() => {
  const store = new Map()
  globalThis.localStorage = {
    getItem: k => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v)),
    removeItem: k => store.delete(k),
  }
})

const node = (id, x, triggers) => ({
  id, seq: 1, x, y: 0, size: 'max', type: 'text',
  typeData: { text: { content: id } }, triggers,
})

describe('валидация цвета', () => {
  it('принимает #rrggbb (любой регистр), остальное игнорирует', () => {
    expect(validColor('#5FB8FF')).toBe('#5fb8ff')
    for (const bad of ['red', '#fff', '#12345g', '5fb8ff', '#5fb8ffaa', null, 42, undefined]) {
      expect(validColor(bad), String(bad)).toBeNull()
    }
    expect(keepColor({ color: 'нет' })).toEqual({})
    expect(keepColor({ color: '#ffffff' })).toEqual({ color: '#ffffff' })
  })

  it('все цвета палитры валидны', () => {
    for (const c of LINK_PALETTE) expect(validColor(c), c).toBe(c)
  })

  it('setTriggerColor красит одну ветку, null сбрасывает; setAll — все', () => {
    const tr = [{ id: 'a', if: 'played', then: 'x' }, { id: 'b', if: 'timer', then: 'y' }]
    const one = setTriggerColor(tr, 1, '#ff6f6f')
    expect(one[0]).toBe(tr[0])
    expect(one[1].color).toBe('#ff6f6f')
    expect(setTriggerColor(one, 1, null)[1]).toEqual(tr[1])
    expect(setAllTriggerColors(tr, '#5fb8ff').map(t => t.color)).toEqual(['#5fb8ff', '#5fb8ff'])
  })
})

describe('отрисовка цвета линии', () => {
  const draw = (trigger, extra = {}) => renderToStaticMarkup(
    <svg>
      <CanvasConnections
        nodes={[node('a', 0, [trigger]), node('b', 600, [])]}
        layer="back" {...extra}
      />
    </svg>,
  )

  it('без color — цвет по типу условия, как раньше', () => {
    expect(draw({ id: 't', if: 'played', then: 'b' })).toContain(`stroke="${LINK_COLORS.plain}"`)
  })

  it('с color — линия этого цвета (ядро и ореол)', () => {
    const html = draw({ id: 't', if: 'played', then: 'b', color: '#ff6fae' })
    expect(html.match(/stroke="#ff6fae"/g)).toHaveLength(2)
    expect(html).not.toContain(LINK_COLORS.plain)
  })

  it('мусорный color игнорируется', () => {
    expect(draw({ id: 't', if: 'played', then: 'b', color: 'red' })).toContain(`stroke="${LINK_COLORS.plain}"`)
  })

  it('наведённая нода (hot, слой front) — тот же цвет', () => {
    const html = renderToStaticMarkup(
      <svg>
        <CanvasConnections
          nodes={[node('a', 0, [{ id: 't', if: 'played', then: 'b', color: '#6bd4a0' }]), node('b', 600, [])]}
          layer="front" hoveredNodeId="a"
        />
      </svg>,
    )
    expect(html).toContain('stroke="#6bd4a0"')
  })
})

describe('обмен pithy-lesson: color', () => {
  const nodes = () => [
    node('a', 0, [
      { id: 't1', if: 'played', then: 'b', color: '#5fb8ff' },
      { id: 't2', if: 'timer', ms: 1000, then: 'b' },
    ]),
    node('b', 600, []),
  ]

  it('экспорт пишет color, у некрашеных поля нет', () => {
    const out = exportLesson(nodes(), { title: 'T' })
    expect(out.nodes[0].triggers[0].color).toBe('#5fb8ff')
    expect('color' in out.nodes[0].triggers[1]).toBe(false)
  })

  it('туда-обратно: цвет сохраняется', () => {
    const { nodes: back } = importLesson(exportLesson(nodes(), { title: 'T' }))
    expect(back[0].triggers[0].color).toBe('#5fb8ff')
    expect(back[0].triggers[1].color).toBeUndefined()
  })

  it('импорт: невалидный цвет отбрасывается, регистр нормализуется', () => {
    const json = exportLesson(nodes(), { title: 'T' })
    json.nodes[0].triggers[0].color = '#FF6FAE'
    json.nodes[0].triggers[1].color = 'зелёный'
    const { nodes: back } = importLesson(json)
    expect(back[0].triggers[0].color).toBe('#ff6fae')
    expect(back[0].triggers[1].color).toBeUndefined()
  })
})

describe('пересборка триггеров не теряет цвет', () => {
  it('syncTriggers (авто/ручной режим таблицы, варианты)', () => {
    const tr = [
      { id: 'c', if: 'table_correct', then: 'x', color: '#ffd75f' },
      { id: 'w', if: 'table_wrong', then: null },
    ]
    const out = syncTriggers(['table_correct', 'table_wrong'], [{ id: 'v1' }], tr)
    expect(out[0].color).toBe('#ffd75f')
    expect(out[1].color).toBeUndefined()
    expect(out).toHaveLength(3)
  })

  it('setSayExit (сказать фразу)', () => {
    const tr = [
      { id: 'd', if: 'say_done', then: null, color: '#c4a7e7' },
      { id: 'w', if: 'say_wrong', then: null },
    ]
    const out = setSayExit(tr, 'say_wrong', 'n9', () => 'new')
    expect(out[0].color).toBe('#c4a7e7')
    expect(out[1].then).toBe('n9')
  })
})

describe('интерфейс палитры', () => {
  it('палитра: все цвета, «сбросить», «всем веткам» только если передан обработчик', () => {
    const html = renderToStaticMarkup(<LinkColorPalette value="#ff6f6f" onPick={() => {}} onApplyAll={() => {}} />)
    for (const c of LINK_PALETTE) expect(html).toContain(c)
    expect(html).toContain('сбросить')
    expect(html).toContain('всем веткам')
    expect(renderToStaticMarkup(<LinkColorPalette onPick={() => {}} />)).not.toContain('всем веткам')
  })

  it('пара «верно/неверно»: кружок цвета есть, когда переданы triggers', () => {
    const base = {
      correctThen: '', wrongThen: '', correctKey: 'fill_correct', wrongKey: 'fill_wrong',
      onSetTrigger: () => {}, otherNodes: [], rowRefs: { current: new Map() },
    }
    const triggers = [
      { id: '1', if: 'fill_correct', then: null, color: '#6bd4a0' },
      { id: '2', if: 'fill_wrong', then: null },
    ]
    const withDots = renderToStaticMarkup(
      <NodeCorrectWrongTriggers {...base} triggers={triggers} onTriggersChange={() => {}} />)
    expect(withDots.match(/class="linkClrDot/g)).toHaveLength(2)
    expect(withDots).toContain('background:#6bd4a0')
    expect(renderToStaticMarkup(<NodeCorrectWrongTriggers {...base} />)).not.toContain('linkClrDot')
  })
})
