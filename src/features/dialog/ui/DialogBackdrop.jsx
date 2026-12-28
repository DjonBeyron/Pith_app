import { memo } from 'react'

// Задняя стена кафе за собеседником (sign — надпись на доске) (владелец 2026-12-04: «стена должна быть ближе и что-то похожее на кафе»): штатный фон сцены в финале выключен (там за головой Мии был пол зала),
// вместо него — близкая стена бара: меловая доска с меню, полка с банками, чашками и бутылками, задняя стойка с кофемашиной и витриной, две лампы.
// Рисунок привязан к линии столешницы (низ — её верхний край) и ужимается на низких экранах; полка и задняя стойка уходят за края. Статика: ни анимаций, ни слушателей.
const cup = (x, y, c) => <path key={`c${x}`} d={`M${x} ${y - 12} h14 v6 a6 6 0 0 1 -6 6 h-2 a6 6 0 0 1 -6 -6 Z M${x + 14} ${y - 10} h2 a3 3 0 0 1 0 6 h-2`} fill={c} stroke={c} strokeWidth="1.6" strokeLinejoin="round" />
const jar = (x, y, c) => <g key={`j${x}`} transform={`translate(${x} ${y}) scale(0.78) translate(${-x} ${-y})`}><rect x={x} y={y - 30} width="20" height="30" rx="4" fill="#e9f3f2" opacity="0.9" /><rect x={x + 2} y={y - 20} width="16" height="18" rx="3" fill={c} /><rect x={x - 1} y={y - 35} width="22" height="6" rx="2" fill="#a67c52" /></g>
const bottle = (x, y, c) => <path key={`b${x}`} d={`M${x} ${y} v-24 q0 -6 4 -8 v-10 h5 v10 q4 2 4 8 v24 Z`} fill={c} transform={`translate(${x} ${y}) scale(1.15) translate(${-x} ${-y})`} />

function DialogBackdrop({ sign = 'CAFE' }) {
  return (
    <div className="dlgBack" aria-hidden="true">
      <svg className="dlgBackArt" viewBox="0 0 430 460" preserveAspectRatio="xMidYMax meet">
        {/* лампы */}
        <path d="M62 -600 V50 M368 -600 V50" stroke="#4a3a2c" strokeWidth="2.5" />
        <path d="M40 78 L50 50 H74 L84 78 Z M346 78 L356 50 H380 L390 78 Z" fill="#2f3542" /><ellipse cx="62" cy="79" rx="13" ry="4" fill="#ffe9a8" /><ellipse cx="368" cy="79" rx="13" ry="4" fill="#ffe9a8" />
        {/* меловая доска с меню */}
        <rect x="128" y="24" width="174" height="112" rx="6" fill="#8a6a3f" /><rect x="135" y="31" width="160" height="98" rx="3" fill="#2e3a36" />
        <text x="215" y="56" fontSize="19" fontWeight="800" textAnchor="middle" fill="#fff8e8" fontFamily="Montserrat, sans-serif" letterSpacing="2" {...(sign.length > 9 ? { textLength: 150, lengthAdjust: 'spacingAndGlyphs' } : {})}>{sign}</text>
        <path d="M150 66 H280" stroke="#ffd257" strokeWidth="2" strokeLinecap="round" />
        <path d="M150 82 H222 M150 97 H208 M150 112 H230" stroke="#d7e2dc" strokeWidth="3" strokeLinecap="round" opacity="0.8" /><path d="M258 82 H280 M258 97 H280 M258 112 H280" stroke="#ffd257" strokeWidth="3" strokeLinecap="round" opacity="0.9" />
        {/* полка */}
        <rect x="-600" y="208" width="1630" height="9" rx="2" fill="#8a6a3f" /><rect x="-600" y="217" width="1630" height="4" fill="#000" opacity="0.12" />
        <path d="M40 221 v16 M390 221 v16" stroke="#6b4a33" strokeWidth="5" strokeLinecap="round" />
        {jar(14, 208, '#c98a4b')}{jar(40, 208, '#7a4b2a')}{bottle(72, 208, '#5f8f6a')}{cup(96, 208, '#fff')}{cup(118, 208, '#f2c7a0')}
        {cup(296, 208, '#fff')}{bottle(322, 208, '#b5533c')}{bottle(340, 208, '#d9a441')}{jar(362, 208, '#e7d3a1')}{jar(390, 208, '#7a4b2a')}
        <path d="M217 190 H247 L242 208 H222 Z" fill="#c9683f" /><rect x="214" y="183" width="36" height="8" rx="2" fill="#d9794d" /><path d="M222 183 q-10 -22 4 -30 q-2 16 8 30 Z M240 183 q2 -26 16 -30 q0 18 -8 30 Z M232 183 q-2 -30 4 -40 q6 16 2 40 Z" fill="#5f8f6a" />
        {/* задняя стойка: столешница и шкафчики */}
        <rect x="-600" y="336" width="1630" height="10" fill="#b58a5e" /><rect x="-600" y="346" width="1630" height="200" fill="#6b4a33" />
        <path d="M-600 352 H1030" stroke="#000" strokeWidth="4" opacity="0.14" />
        {/* витрина с выпечкой слева */}
        <rect x="6" y="330" width="92" height="6" rx="3" fill="#d9dde6" /><path d="M12 330 a40 44 0 0 1 80 0 Z" fill="#e9f3f2" opacity="0.55" />
        <path d="M30 330 a10 9 0 0 1 20 0 Z" fill="#d9a441" /><path d="M54 330 a10 9 0 0 1 20 0 Z" fill="#c98a4b" /><path d="M42 318 a10 9 0 0 1 20 0 Z" fill="#e7b96a" /><circle cx="52" cy="285" r="4" fill="#b9bfcc" />
        {/* кофемашина справа */}
        <rect x="322" y="254" width="88" height="82" rx="8" fill="#3a3f4b" /><rect x="322" y="254" width="88" height="20" rx="8" fill="#555b69" />
        <circle cx="340" cy="264" r="4" fill="#b6fe3b" /><circle cx="354" cy="264" r="4" fill="#ffd257" /><rect x="372" y="260" width="28" height="8" rx="4" fill="#23262e" />
        <rect x="338" y="282" width="56" height="34" rx="4" fill="#23262e" /><rect x="360" y="282" width="12" height="12" fill="#8a8f9c" /><rect x="352" y="326" width="28" height="5" rx="2" fill="#8a8f9c" />
        {cup(359, 326, '#fff')}
      </svg>
    </div>
  )
}

export default memo(DialogBackdrop)
