// Ручной цвет линии связи (triggers[].color) — чтобы в большой схеме можно
// было отследить ветку глазами. Необязательное поле #rrggbb; всё невалидное
// молча игнорируется (линия берёт цвет по типу условия, см. canvasLineStyle.js).

// Готовые цвета палитры: в тон редактору (лайм, голубой, жёлтый и т.д.)
export const LINK_PALETTE = [
  '#5fb8ff', '#ffd75f', '#6bd4a0', '#ff6f6f', '#ff9f5f',
  '#c4a7e7', '#ff6fae', '#b6fe3b', '#ffffff',
]

const HEX = /^#[0-9a-f]{6}$/i

// '#RRGGBB' → '#rrggbb'; всё остальное → null
export function validColor(c) {
  return typeof c === 'string' && HEX.test(c) ? c.toLowerCase() : null
}

// Для сборки нового объекта триггера: `{ ...keepColor(old) }` — цвет не теряется
export function keepColor(t) {
  const c = validColor(t?.color)
  return c ? { color: c } : {}
}

// Цвет одному триггеру (match — индекс или функция-предикат); null — сбросить
export function setTriggerColor(triggers, match, color) {
  const hit = typeof match === 'function' ? match : (_, i) => i === match
  const c = validColor(color)
  return (triggers ?? []).map((t, i) => {
    if (!hit(t, i)) return t
    const { color: _old, ...rest } = t
    return c ? { ...rest, color: c } : rest
  })
}

// Один цвет всем веткам ноды; null — сбросить у всех
export function setAllTriggerColors(triggers, color) {
  return setTriggerColor(triggers, () => true, color)
}
