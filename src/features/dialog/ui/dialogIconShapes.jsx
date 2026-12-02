// Фигуры-иконки для картинок вариантов диалога (плоские SVG 64×64, рисуются кодом): только компоненты — таблицу id → фигура и помощники держит dialogIcons.js.
const CRUST = '#d9922f'
const CHEESE = '#f7c948'
const RED = '#d6453d'

export function Pizza({ scale = 1, toppings = null, half = false }) {
  const r = 28 * scale
  return (
    <svg viewBox="0 0 64 64" aria-hidden="true">
      <circle cx="32" cy="32" r={r} fill={CRUST} />
      <circle cx="32" cy="32" r={r * 0.86} fill={CHEESE} />
      {toppings === 'pepperoni' && [[24, 24], [40, 26], [30, 38], [43, 40], [20, 38]].map(([x, y], i) => <circle key={i} cx={x} cy={y} r="4.5" fill={RED} />)}
      {toppings === 'cheese' && [[25, 26], [38, 24], [31, 36], [42, 38]].map(([x, y], i) => <ellipse key={i} cx={x} cy={y} rx="3.6" ry="2.4" fill="#fff3b8" />)}
      {half && (
        <>
          <path d="M32 4 A28 28 0 0 1 32 60 Z" fill={CRUST} />
          <path d="M32 7.5 A24.1 24.1 0 0 1 32 56.5 Z" fill="#c8362f" opacity="0.25" />
          {[[40, 22], [43, 36], [38, 46]].map(([x, y], i) => <circle key={i} cx={x} cy={y} r="4.2" fill={RED} />)}
          {[[22, 24], [24, 38], [20, 46]].map(([x, y], i) => <ellipse key={i} cx={x} cy={y} rx="3.4" ry="2.3" fill="#fff3b8" />)}
          <path d="M32 7 A24.2 24.2 0 0 0 32 57 Z" fill={CHEESE} />
          {[[22, 24], [24, 38], [20, 46]].map(([x, y], i) => <ellipse key={`c${i}`} cx={x} cy={y} rx="3.4" ry="2.3" fill="#fff3b8" />)}
          <line x1="32" y1="5" x2="32" y2="59" stroke="#7a4a12" strokeWidth="1.6" />
        </>
      )}
    </svg>
  )
}

export function Cup({ fill, lid = '#e8eaee' }) {
  return (
    <svg viewBox="0 0 64 64" aria-hidden="true">
      <rect x="40" y="2" width="4" height="18" rx="2" fill="#e5554f" transform="rotate(12 42 12)" />
      <rect x="16" y="14" width="32" height="6" rx="3" fill={lid} />
      <path d="M18 20 H46 L43 58 H21 Z" fill={fill} />
      <path d="M19.5 30 H44.5 L43.4 44 H20.6 Z" fill="#fff" opacity="0.18" />
    </svg>
  )
}

export function Cake() {
  return (
    <svg viewBox="0 0 64 64" aria-hidden="true">
      <path d="M8 44 L56 44 L56 54 Q32 60 8 54 Z" fill="#6b3a1e" />
      <path d="M8 30 L56 30 L56 44 L8 44 Z" fill="#8a4b26" />
      <path d="M8 30 Q16 20 32 22 Q48 20 56 30 Z" fill="#5a2f16" />
      <path d="M12 30 q4 8 8 0 q4 8 8 0 q4 8 8 0 q4 8 8 0 q4 8 8 0" fill="#f5e6d3" />
      <circle cx="32" cy="16" r="5" fill="#e5554f" />
    </svg>
  )
}

export function IceCream() {
  return (
    <svg viewBox="0 0 64 64" aria-hidden="true">
      <path d="M22 30 L42 30 L32 60 Z" fill="#d9922f" />
      <circle cx="32" cy="22" r="13" fill="#f4b6c9" />
      <circle cx="25" cy="27" r="8" fill="#ffe0a3" />
      <circle cx="39" cy="27" r="8" fill="#b8e3d0" />
      <circle cx="32" cy="9" r="3.2" fill="#e5554f" />
    </svg>
  )
}

export function Salad() {
  return (
    <svg viewBox="0 0 64 64" aria-hidden="true">
      <path d="M6 32 H58 Q56 54 32 56 Q8 54 6 32 Z" fill="#e8eaee" />
      <circle cx="20" cy="28" r="9" fill="#5fae4b" />
      <circle cx="34" cy="24" r="10" fill="#7bc65f" />
      <circle cx="46" cy="29" r="8" fill="#5fae4b" />
      <circle cx="30" cy="30" r="4" fill="#e5554f" />
      <circle cx="42" cy="32" r="3" fill="#f7c948" />
    </svg>
  )
}

/** «Save money» — монета */
export function Coin() {
  return (
    <svg viewBox="0 0 64 64" aria-hidden="true">
      <circle cx="32" cy="32" r="24" fill="#f7c948" />
      <circle cx="32" cy="32" r="18" fill="none" stroke="#d9a520" strokeWidth="3" />
      <path d="M36 25 Q32 21 28 24 Q24 28 32 32 Q40 36 36 40 Q32 43 27 39 M32 19 V45" fill="none" stroke="#b8860b" strokeWidth="3" strokeLinecap="round" />
    </svg>
  )
}

/** «Eat healthy» — яблоко */
export function Apple() {
  return (
    <svg viewBox="0 0 64 64" aria-hidden="true">
      <path d="M32 20 Q20 12 12 24 Q6 40 20 54 Q26 58 32 54 Q38 58 44 54 Q58 40 52 24 Q44 12 32 20 Z" fill="#e5554f" />
      <path d="M32 20 Q32 12 36 8" fill="none" stroke="#7a4b2a" strokeWidth="3" strokeLinecap="round" />
      <path d="M36 12 Q46 6 50 14 Q42 18 36 12 Z" fill="#5fae4b" />
    </svg>
  )
}
