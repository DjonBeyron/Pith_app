import { useEffect, useRef } from 'react'

// Адаптивная посадка сцены над нижней панелью (владелец 2026-12-03: «Мия ниже», «крупнее на 20 %», «по центру относительно своих глаз», «барная стойка перед Мией»).
// Сцена стоит НЕподвижно; её масштаб и сдвиг считаются по высоте экрана H и панели P. Над панелью — столешница барной стойки (COUNTER px, .dlgCounter); линия ошейника Мии (COLLAR высоты
// сцены) — у края столешницы: над стойкой голова и ошейник. Масштаб k — наибольший, при котором над головой Мии ещё помещаются облачко (≈ BUB_PX на экране) и ряд
// картинок (≈ 88 px) под верхней строкой (≈ 56 px); не больше KMAX = 1,78 и не меньше 0,92. По горизонтали сцена сдвинута так, чтобы СЕРЕДИНА ГЛАЗ Мии была на оси экрана (спрайт с хвостом
// несимметричен) + SIDE (владелец 2026-12-09: Мия выходит сразу правее оси — слева место под варианты ответа): замер .cat-eyes, --dlg-dx. Панель при этом низкая (PANEL_PX), а сцена сидит как на высокой (SCENE_PANEL): между столешницей и панелью — передняя стенка стойки. Пишется переменными на корне (без state: React размеры не видит); панель низкая, выезжает один раз и стоит на месте — сцена не прыгает.
export const KMAX = 1.28 // владелец 2026-12-04: «Мию делаем меньше на 20 %» (было 1,78), 2026-12-09: ещё на 10 % (было 1,42)
export const COLLAR = 0.895 // линия под кулоном Мии (ошейник и кулон целиком над стойкой), в долях высоты сцены до масштаба
export const HEAD = 0.168   // от этой линии до кончиков ушей, в долях высоты сцены × k
export const PENDANT_UP = 0.0303 // от линии COLLAR вверх до нижнего края кулона, в долях высоты сцены (замер спрайта mia2)
export const GAP = 8        // СТРОГО (владелец 2026-12-17): низ кулона всегда выше края столешницы минимум на столько px — на любом экране
export const SCENE_RATIO = 360 / 640 // пропорции холста сцены: слой Мии не шире H × это (--dlg-w) — иначе на широком экране сцена росла бы по ширине и Мия уезжала под стойку
export const KB_EXTRA = 110 // на столько вырастает панель в режиме «ответ текстом» (клавиатура приложения) — тот же размер в dialog-screen.css (--dlg-kbx)
export const KMIN = 0.92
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
export const SIGN_ROOM = 106 // справа на стойке табличка и звонок: кулон Мии (на её оси) не должен прятаться за табличкой — ось не ближе этого к правой половине (владелец 2026-12-17)
export const sideOf = W => Math.round(Math.max(0, Math.min(SIDE_VW * W, SIDE_MAX, W / 2 - SIGN_ROOM)))
const TOP_BAND = 56         // верхняя строка (назад, звёзды, Пит)
const CARDS_H = 88          // ряд картинок вариантов
export const RAISE = 0.1    // всё кафе поднято ещё на 10 % высоты экрана (владелец 2026-12-10) — насколько хватает места над головой Мии под облачко; под стойкой место вариантам ответа

export const dropOf = (H, k) => Math.max(0, Math.min(LOWER * HEAD * H * k, PENDANT_UP * H * k - GAP)) // на сколько Мия опущена за стойку: не глубже, чем до кулона с запасом GAP

// extra — панель выросла (клавиатура): сцена поднимается на lift ≤ extra — сколько хватает места над головой Мии под облачко при самом мелком масштабе (на низком экране клавиатура просто закрывает фасад стойки: до столешницы она не достаёт)
export function fitOf(H, P, extra = 0) {
  const head = HEAD * H + TAIL
  const lift = Math.floor(Math.max(0, Math.min(extra, H - P - COUNTER - TOP_BAND - BUB_PX - KMAX * head + dropOf(H, KMAX)))) // поднимаем, пока Мия остаётся того же размера
  const line0 = H - P - lift - COUNTER
  const raise = Math.floor(Math.min(RAISE * H, Math.max(0, line0 - (TOP_BAND + BUB_PX + head * KMAX - dropOf(H, KMAX))))) // подъём — только из свободного места: облачко не уходит под верхнюю строку
  const line = line0 - raise
  const free = line - TOP_BAND - BUB_PX, kLow = free / (head - LOWER * HEAD * H) // облачко помещается с учётом того, что Мия опущена за стойку (drop)
  const k = Math.min(KMAX, Math.max(KMIN, dropOf(H, kLow) < LOWER * HEAD * H * kLow ? (free - GAP) / (head - PENDANT_UP * H) : kLow))
  const drop = dropOf(H, k)
  const shift = Math.round(line - H / 2 - (COLLAR - 0.5) * H * k + drop)
  const bubbleTop = line + drop - head * k - BUB_PX
  return { k, shift, raise, lift, line, cardsTop: Math.max(TOP_BAND - 8, Math.round(bubbleTop - CARDS_H)) }
}

/** Сдвиг сцены, при котором середина глаз Мии встанет на axis + side. Сцена может быть В ДВИЖЕНИИ (transform доезжает 0,38 с): now = { tx, k } — её сдвиг и масштаб сейчас.
 *  Раньше новый сдвиг считался от записанного, а не от текущего: второй замер посреди анимации прибавлял поправку ещё раз — Мия уезжала за край экрана (журнал владельца 2026-12-18) */
export function dxOf({ eyesX, axis, side, k, now }) {
  const e = (eyesX - axis - now.tx) / (now.k || 1) // глаза относительно центра слоя, до масштаба
  return Math.round(side - e * k)
}
const nowOf = scn => { try { const m = new DOMMatrixReadOnly(getComputedStyle(scn).transform); return { tx: m.m41, k: m.a || 1 } } catch { return { tx: 0, k: 1 } } }

const FLIP = { duration: 380, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' } // как въезд панели (dialog-panel.css)
const flip = (el, d) => { if (el?.animate && Math.abs(d) >= 1) el.animate([{ transform: `translateY(${d}px)` }, { transform: 'translateY(0)' }], FLIP) }

// extra — на сколько сейчас выросла панель (KB_EXTRA в режиме клавиатуры, иначе 0): сцена пересаживается выше, стойка и подсказки доезжают плавно (только transform)
export function useSceneFit(rootRef, panelRef, extra = 0) {
  const extraRef = useRef(extra), applyRef = useRef(null)
  useEffect(() => {
    const root = rootRef.current
    const panel = panelRef.current
    if (!root || !panel || typeof ResizeObserver === 'undefined') return undefined
    let raf = 0, tries = 0, was = null
    const apply = () => {
      const W = root.clientWidth, H = root.clientHeight, grow = extraRef.current
      const real = Math.max(PANEL_PX, panel.offsetHeight - KB_EXTRA) // видимая панель без клавиатуры (с safe-area): сама панель всегда «высокая», лишнее уведено за край (transform)
      const base = scenePanelOf(W) + real - PANEL_PX
      const { k, shift, cardsTop, raise, lift } = fitOf(H, base, grow), sceneP = base + lift + raise, realP = real + grow
      root.style.setProperty('--dlg-k', String(k))
      root.style.setProperty('--dlg-shift', `${shift}px`)
      root.style.setProperty('--dlg-w', `${Math.round(Math.min(W, H * SCENE_RATIO))}px`) // ширина слоя Мии: сцена всегда вписана по высоте
      root.style.setProperty('--dlg-cards-top', `${cardsTop}px`)
      root.style.setProperty('--dlg-real-panel', `${realP}px`) // настоящая панель: над её краем встают варианты ответа
      root.style.setProperty('--dlg-panel-h', `${sceneP}px`) // высота «подставки» сцены: стойка, фон, варианты-подсказки стоят над ней; нижняя часть стойки (фасад) уходит под низкую панель
      if (was && was.H === H && was.W === W) { // панель выросла / сжалась: стойка, стена и подсказки не прыгают, а доезжают
        flip(root.querySelector('.dlgCounter'), sceneP - was.sceneP); flip(root.querySelector('.dlgBackArt'), sceneP - was.sceneP); flip(root.querySelector('.dlgSide'), realP - was.realP)
      }
      was = { H, W, sceneP, realP }
      const eyes = root.querySelector('.cat-eyes')?.getBoundingClientRect(), box = root.getBoundingClientRect(), side = sideOf(box.width)
      root.style.setProperty('--dlg-side', `${side}px`)
      if (eyes?.width && root.dataset.mia !== 'gone') root.style.setProperty('--dlg-dx', `${dxOf({ eyesX: eyes.left + eyes.width / 2, axis: box.left + box.width / 2, side, k, now: nowOf(root.querySelector('.dlgScene .scn')) })}px`) // Мия убежала за край (translate) — не меряем
      else if (tries++ < 120) raf = requestAnimationFrame(apply) // спрайт Мии ещё не отрисован — глаза замерим следующим кадром (иначе Мия встала бы на ось и потом переехала)
    }
    applyRef.current = apply
    apply()
    const ro = new ResizeObserver(apply)
    ro.observe(root)
    ro.observe(panel)
    return () => { cancelAnimationFrame(raf); ro.disconnect(); applyRef.current = null }
  }, [rootRef, panelRef])
  useEffect(() => { extraRef.current = extra; applyRef.current?.() }, [extra])
}
