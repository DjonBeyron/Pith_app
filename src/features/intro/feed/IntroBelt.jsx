import { memo } from 'react'

// Бутафорский «конвейер» за спиной Пита на его слайде ленты: три дорожки и пилюли игры «Встряхни память», плывущие сверху вниз.
// Только декорация: 10 пилюль (5 × 2 одинаковые половины ленты) на ОДНОЙ ленте; движется лента целиком одной CSS-анимацией transform
// (бесшовно: сдвиг ровно на половину), дорожки — фон контейнера. Ни JS на кадр, ни теней, ни фильтров; чанк игры не подключается —
// форма и цвета пилюль повторены в styles/intro-belt.css. Движение — только у живого слайда (data-live у .introSelfie).
const PILLS = [
  { lane: 0, y: 3, w: 26, fill: 0 },
  { lane: 2, y: 19, w: 22, fill: 60 },
  { lane: 1, y: 40, w: 28, fill: 0 },
  { lane: 0, y: 58, w: 20, fill: 35 },
  { lane: 2, y: 79, w: 24, fill: 0 },
]
const HALVES = [0, 1]

function IntroBelt() {
  return (
    <div className="introBelt" aria-hidden="true">
      <div className="introBeltRun">
        {HALVES.map(h => PILLS.map((p, i) => (
          <i key={`${h}:${i}`} data-lane={p.lane} style={{ top: `${(p.y + h * 100) / 2}%`, width: `${p.w}%`, '--fill': `${p.fill}%` }} />
        )))}
      </div>
    </div>
  )
}
export default memo(IntroBelt)
