import { describe, it, expect } from 'vitest'
import { overlayTarget } from './circleOverlay.js'

const rect = (left, top, s) => ({ left, top, width: s, height: s })
const box = { left: 0, top: 0, bottom: 812, width: 375 }
const feed = { top: 52, bottom: 725 }

describe('кружок слоем поверх ленты: куда лететь', () => {
  it('виден целиком и помещается рядом — остаётся у своего места, по центру ширины', () => {
    const t = overlayTarget({ size: 188, rect: rect(13, 300, 188), box, feed, viewH: 812 })
    expect(t.width).toBe(327); expect(t.tx).toBe(80.5); expect(t.ty).toBe(0)
  })
  it('обрезан сверху или снизу — летит в видимую часть ленты с отступом, не дальше нужного', () => {
    const up = overlayTarget({ size: 188, rect: rect(13, -42, 188), box, feed, viewH: 812 })
    expect(-42 + 94 + up.ty - 327 / 2).toBe(52 + 12) // верх раскрытого = верх ленты + отступ
    const down = overlayTarget({ size: 188, rect: rect(13, 631, 188), box, feed, viewH: 812 })
    expect(631 + 94 + down.ty + 327 / 2).toBe(725 - 12)
  })
  it('низкая видимая часть (клавиатура, маленький экран) — кружок меньше, но не меньше своего размера', () => {
    const t = overlayTarget({ size: 160, rect: rect(13, 200, 160), box: { left: 0, top: 0, bottom: 568, width: 320 }, feed: { top: 52, bottom: 481 }, viewH: 300 })
    expect(t.width).toBe(300 - 12 - 52 - 12)
    expect(overlayTarget({ size: 160, rect: rect(13, 60, 160), box, feed: { top: 52, bottom: 200 }, viewH: 812 }).ratio).toBe(1)
  })
})
