import { useEffect } from 'react'

// Адаптивная посадка сцены над нижней панелью (владелец 2026-12-03: «Мия ниже», «крупнее на 20 %», «по центру относительно своих глаз», «барная стойка перед Мией»).
// Сцена стоит НЕподвижно; её масштаб и сдвиг считаются по высоте экрана H и панели P. Над панелью — столешница барной стойки (COUNTER px, .dlgCounter); линия ошейника Мии (COLLAR высоты
// сцены) — у края столешницы: над стойкой голова и ошейник. Масштаб k — наибольший, при котором над головой Мии ещё помещаются облачко (≈ BUB_PX на экране) и ряд
// картинок (≈ 88 px) под верхней строкой (≈ 56 px); не больше KMAX = 1,78 и не меньше 0,92. По горизонтали сцена сдвинута так, чтобы СЕРЕДИНА ГЛАЗ Мии была на оси экрана (спрайт с хвостом
// несимметричен) + SIDE (владелец 2026-12-09: Мия выходит сразу правее оси — слева место под варианты ответа): замер .cat-eyes, --dlg-dx. Панель при этом низкая (PANEL_PX), а сцена сидит как на высокой (SCENE_PANEL): между столешницей и панелью — передняя стенка стойки. Пишется переменными на корне (без state: React размеры не видит); панель низкая, выезжает один раз и стоит на месте — сцена не прыгает.
export const KMAX = 1.28 // владелец 2026-12-04: «Мию делаем меньше на 20 %» (было 1,78), 2026-12-09: ещё на 10 % (было 1,42)
export const COLLAR = 0.895 // линия под кулоном Мии (ошейник и кулон целиком над стойкой), в долях высоты сцены до масштаба
export const HEAD = 0.168   // от этой линии до кончиков ушей, в долях высоты сцены × k
export const LOWER = 0.1    // Мия сидит ниже на 10 % своей видимой высоты (владелец 2026-12-09): ошейник уходит под край столешницы
export const PANEL_PX = 118 // настоящая нижняя панель (без safe-area) — тот же размер в dialog-panel.css (.dlgPanel height); сцена на неё НЕ опирается
export const SCENE_PANEL = 261 // «виртуальная» панель, на которую сажаем сцену (владелец 2026-12-09: «сцену вниз опускать не нужно»): высота панели v3.3.482 — Мия, столешница и всё на стойке стоят там же, где стояли
export const SCENE_PANEL_NARROW = 275 // на экранах уже 360 px тогдашняя панель была выше (подпись кнопки переносилась): сцена стояла на 14 px выше
export const scenePanelOf = W => (W < 360 ? SCENE_PANEL_NARROW : SCENE_PANEL)
export const COUNTER = 46   // столешница стойки (вид сверху) и её кромка над панелью, px
export const TAIL = 18      // хвостик облачка и зазор до ушей, px сцены (× k на экране): облачко ушей не касается
export const BUB_PX = 105   // облачко в две строки + зазор до картинок, px экрана (шрифт облачка от масштаба не зависит; на 10 % меньше прежних 116)
export const SIDE_VW = 0.23 // Мия правее оси экрана на столько ширины (но не больше SIDE_MAX px)
export const SIDE_MAX = 104
export const sideOf = W => Math.round(Math.min(SIDE_VW * W, SIDE_MAX))
const TOP_BAND = 56         // верхняя строка (назад, звёзды, Пит)
const CARDS_H = 88          // ряд картинок вариантов
export const RAISE = 0.1    // всё кафе поднято ещё на 10 % высоты экрана (владелец 2026-12-10) — насколько хватает места над головой Мии под облачко; под стойкой место вариантам ответа

export function fitOf(H, P) {
  const line0 = H - P - COUNTER
  const raise = Math.round(Math.min(RAISE * H, Math.max(0, line0 - (TOP_BAND + BUB_PX + (HEAD * H + TAIL) * KMAX - LOWER * HEAD * H * KMAX)))) // подъём — только из свободного места: облачко не уходит под верхнюю строку
  const line = line0 - raise
  const k = Math.min(KMAX, Math.max(0.92, (line - TOP_BAND - BUB_PX) / (HEAD * H + TAIL))) // картинки вариантов больше не стоят над облачком (они под стойкой) — их ряд в расчёт не берём
  const drop = LOWER * HEAD * H * k
  const shift = Math.round(line - H / 2 - (COLLAR - 0.5) * H * k + drop)
  const bubbleTop = line + drop - (HEAD * H + TAIL) * k - BUB_PX
  return { k, shift, raise, cardsTop: Math.max(TOP_BAND - 8, Math.round(bubbleTop - CARDS_H)) }
}

export function useSceneFit(rootRef, panelRef) {
  useEffect(() => {
    const root = rootRef.current
    const panel = panelRef.current
    if (!root || !panel || typeof ResizeObserver === 'undefined') return undefined
    let raf = 0, tries = 0
    const apply = () => {
      const base = scenePanelOf(root.clientWidth) + Math.max(0, panel.offsetHeight - PANEL_PX)
      const { k, shift, cardsTop, raise } = fitOf(root.clientHeight, base), sceneP = base + raise
      root.style.setProperty('--dlg-k', String(k))
      root.style.setProperty('--dlg-shift', `${shift}px`)
      root.style.setProperty('--dlg-cards-top', `${cardsTop}px`)
      root.style.setProperty('--dlg-real-panel', `${panel.offsetHeight}px`) // настоящая панель: над её краем встают варианты ответа
      root.style.setProperty('--dlg-panel-h', `${sceneP}px`) // высота «подставки» сцены: стойка, фон, варианты-подсказки стоят над ней; нижняя часть стойки (фасад) уходит под низкую панель
      const eyes = root.querySelector('.cat-eyes')?.getBoundingClientRect(), box = root.getBoundingClientRect(), side = sideOf(box.width)
      root.style.setProperty('--dlg-side', `${side}px`)
      if (eyes?.width) root.style.setProperty('--dlg-dx', `${Math.round((parseFloat(root.style.getPropertyValue('--dlg-dx')) || 0) + box.left + box.width / 2 + side - eyes.left - eyes.width / 2)}px`)
      else if (tries++ < 120) raf = requestAnimationFrame(apply) // спрайт Мии ещё не отрисован — глаза замерим следующим кадром (иначе Мия встала бы на ось и потом переехала)
    }
    apply()
    const ro = new ResizeObserver(apply)
    ro.observe(root)
    ro.observe(panel)
    return () => { cancelAnimationFrame(raf); ro.disconnect() }
  }, [rootRef, panelRef])
}
