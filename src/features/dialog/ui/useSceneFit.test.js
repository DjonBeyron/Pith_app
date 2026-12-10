import { describe, it, expect } from 'vitest'
import { fitOf, sideOf, KMAX, COLLAR, HEAD, COUNTER, TAIL, BUB_PX, LOWER, SIDE_MAX, SCENE_PANEL, SCENE_PANEL_NARROW, PANEL_PX, scenePanelOf } from './useSceneFit.js'

const at = (H, f, frac) => H / 2 + (frac - 0.5) * H * f.k + f.shift

describe('fitOf: посадка сцены', () => {
  it('ошейник Мии — чуть под краем столешницы стойки (ниже на 10 % видимой высоты)', () => {
    for (const [H, P] of [[812, 265], [874, 270], [700, 260], [560, 265]]) {
      const f = fitOf(H, P)
      expect(Math.abs(at(H, f, COLLAR) - (H - P - COUNTER - f.raise) - LOWER * HEAD * H * f.k)).toBeLessThan(2)
      expect(f.k).toBeLessThanOrEqual(KMAX)
    }
  })
  it('обычный телефон (375×812 и выше): потолок масштаба (Мия на 20 % и ещё на 10 % меньше прежних 1,78)', () => {
    expect(fitOf(812, SCENE_PANEL).k).toBe(KMAX)
    expect(fitOf(874, SCENE_PANEL + 34).k).toBe(KMAX)
    expect(KMAX).toBeCloseTo(1.78 * 0.8 * 0.9, 1)
  })
  it('над головой Мии остаётся место облачку и картинкам под верхней строкой', () => {
    for (const [H, P] of [[812, 265], [700, 260], [667, 261]]) {
      const f = fitOf(H, P), top = at(H, f, COLLAR - HEAD)
      expect(top - TAIL * f.k - BUB_PX).toBeGreaterThanOrEqual(56 - 1)
    }
  })
  it('кафе поднято на 10 % высоты экрана — только из свободного места над головой Мии', () => {
    expect(fitOf(812, SCENE_PANEL).raise).toBe(81)
    expect(fitOf(812, SCENE_PANEL).k).toBe(KMAX)
    expect(fitOf(568, SCENE_PANEL_NARROW).raise).toBe(0) // низкий экран: места нет — не поднимаем
    expect(fitOf(667, SCENE_PANEL).raise).toBeGreaterThan(0)
  })
  it('низкий экран: масштаб не ниже 0,92', () => {
    expect(fitOf(420, 220).k).toBe(0.92)
  })
  it('сцена сидит на «высокой» подставке, а не на низкой панели: столешница на 375×812 — на y = 505 (как в v3.3.482)', () => {
    expect(PANEL_PX).toBe(118) // фон панели — под две строки услышанного над кругом (владелец 2026-12-10), а сцена по-прежнему на SCENE_PANEL
    expect(PANEL_PX).toBeLessThan(SCENE_PANEL)
    expect(812 - scenePanelOf(375) - COUNTER).toBe(505)
    expect(scenePanelOf(320)).toBe(SCENE_PANEL_NARROW)
    expect(568 - scenePanelOf(320) - COUNTER).toBe(247)
  })
  it('Мия стоит правее оси: 23 % ширины, но не больше SIDE_MAX', () => {
    expect(sideOf(375)).toBe(86)
    expect(sideOf(320)).toBe(74)
    expect(sideOf(900)).toBe(SIDE_MAX)
  })
})
