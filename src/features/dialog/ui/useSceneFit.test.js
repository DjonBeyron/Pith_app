import { describe, it, expect } from 'vitest'
import { dxOf, fitOf, sideOf, KMAX, COLLAR, HEAD, COUNTER, TAIL, BUB_PX, SIDE_MAX, PENDANT_UP, GAP, KB_EXTRA, KMIN, dropOf, SCENE_PANEL, SCENE_PANEL_NARROW, PANEL_PX, scenePanelOf } from './useSceneFit.js'

const at = (H, f, frac) => H / 2 + (frac - 0.5) * H * f.k + f.shift

describe('fitOf: посадка сцены', () => {
  it('ошейник Мии — чуть под краем столешницы стойки, но не глубже, чем до кулона', () => {
    for (const [H, P] of [[812, 265], [874, 270], [700, 260], [560, 265]]) {
      const f = fitOf(H, P)
      expect(Math.abs(at(H, f, COLLAR) - (H - P - COUNTER - f.raise) - dropOf(H, f.k))).toBeLessThan(2)
      expect(f.k).toBeLessThanOrEqual(KMAX)
    }
  })
  it('СТРОГО: кулон Мии целиком над столешницей с запасом — на любом экране и с клавиатурой', () => {
    for (const H of [420, 480, 560, 568, 640, 667, 720, 812, 896, 1024, 1366]) for (const P of [SCENE_PANEL, SCENE_PANEL_NARROW, SCENE_PANEL + 34]) for (const extra of [0, KB_EXTRA]) {
      const f = fitOf(H, P, extra)
      expect(f.line - at(H, f, COLLAR - PENDANT_UP)).toBeGreaterThanOrEqual(GAP - 1) // низ кулона выше края столешницы
      expect(f.line - at(H, f, COLLAR - PENDANT_UP)).toBeLessThan(0.02 * H * KMAX) // и не висит высоко: Мия именно «по кулон» за стойкой
    }
  })
  it('клавиатура: сцена поднимается на рост панели, пока облачку хватает места; Мия при этом не мельчает на обычном телефоне', () => {
    const a = fitOf(812, SCENE_PANEL), b = fitOf(812, SCENE_PANEL, KB_EXTRA)
    expect(b.lift).toBe(KB_EXTRA)
    expect(b.k).toBe(KMAX)
    expect(a.line - b.line).toBeGreaterThan(40) // стойка с Мией выше
    expect(a.line - b.line).toBeLessThanOrEqual(KB_EXTRA)
    expect(fitOf(568, SCENE_PANEL_NARROW, KB_EXTRA).lift).toBe(0) // низкий экран: поднимать некуда — клавиатура закрывает только фасад стойки
    expect(fitOf(667, SCENE_PANEL, KB_EXTRA).k).toBe(fitOf(667, SCENE_PANEL).k) // Мия от клавиатуры не мельчает
    expect(KB_EXTRA + PANEL_PX).toBeLessThan(SCENE_PANEL) // панель с клавиатурой ниже столешницы: до Мии не достаёт даже без подъёма
    for (const H of [600, 667, 740]) { const f = fitOf(H, SCENE_PANEL, KB_EXTRA); expect(f.k).toBeGreaterThanOrEqual(KMIN); expect(at(H, f, COLLAR - HEAD) - TAIL * f.k - BUB_PX + dropOf(H, f.k)).toBeGreaterThanOrEqual(56 - 1) }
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
    expect(sideOf(375)).toBe(82) // не 86: кулон не заходит за табличку «RING TO ORDER»
    expect(sideOf(320)).toBe(54)
    expect(sideOf(900)).toBe(SIDE_MAX)
  })
  it('сдвиг под глаза Мии не зависит от того, доехала ли сцена: замер посреди анимации даёт тот же ответ (владелец 2026-12-18: «Мия наполовину за экраном»)', () => {
    const e = 30, k = 1.28, axis = 201, side = 92 // глаза на 30 px сцены правее центра слоя
    const want = dxOf({ eyesX: axis + 0 + 1 * e, axis, side, k, now: { tx: 0, k: 1 } })
    expect(want).toBe(Math.round(side - e * k))
    for (const now of [{ tx: 20, k: 1.1 }, { tx: want, k }, { tx: -40, k: 0.92 }]) expect(dxOf({ eyesX: axis + now.tx + now.k * e, axis, side, k, now })).toBe(want)
  })
})
