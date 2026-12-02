// Картинки вариантов ответа в диалоге (правило владельца: «в диалогах стремиться к простым вещам, визуализация очевидна»): простые плоские SVG — пицца
// (малая/большая, сырная, пепперони, «пополам»), стаканы (кола, сок), торт, мороженое, салат, чек. Фигуры — dialogIconShapes.jsx, здесь таблица
// id → { C: фигура, props } и помощники. iconFor(id) → спецификация или null (тогда карточка без картинки). Подпись по умолчанию — id с заглавной (Cheese, Cola).
import { Pizza, Cup, Cake, IceCream, Salad, Coin, Apple } from './dialogIconShapes.jsx'

const ICONS = {
  pizza: { C: Pizza, props: { toppings: 'cheese' } },
  small: { C: Pizza, props: { scale: 0.62, toppings: 'cheese' } },
  large: { C: Pizza, props: { scale: 1.1, toppings: 'cheese' } },
  cheese: { C: Pizza, props: { toppings: 'cheese' } },
  pepperoni: { C: Pizza, props: { toppings: 'pepperoni' } },
  halves: { C: Pizza, props: { half: true } },
  'half and half': { C: Pizza, props: { half: true } },
  cola: { C: Cup, props: { fill: '#4a2a1b' } },
  juice: { C: Cup, props: { fill: '#f08a24' } },
  tea: { C: Cup, props: { fill: '#c98a3c' } },
  coffee: { C: Cup, props: { fill: '#5a3a26' } },
  drink: { C: Cup, props: { fill: '#4aa3d6' } },
  cake: { C: Cake, props: {} },
  dessert: { C: Cake, props: {} },
  'ice cream': { C: IceCream, props: {} },
  salad: { C: Salad, props: {} },
  'save money': { C: Coin, props: {} },   // причины для хода-переноса («I'm trying to save money / eat healthy»)
  'eat healthy': { C: Apple, props: {} },
}

export const iconFor = id => ICONS[String(id ?? '').toLowerCase()] ?? null
export const isPrice = id => /^\d+$/.test(String(id ?? '').trim())
export const labelOf = id => { const s = String(id ?? '').trim(); return s ? s[0].toUpperCase() + s.slice(1) : '' }
