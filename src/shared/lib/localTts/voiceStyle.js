// «Как звучит» голос при озвучке на ПК — настройки поверх пресета (владелец 2026-12-11: «выбирать доп. параметры… и сохранить для Пита или Мии»). Настроение текстом модель клонирования не принимает
// (оно берётся из образца), зато есть: живость интонации (temperature модели), разброс (top_p), яркость (подъём верхних частот, дБ) и выравнивание громкости — сервер: tools/local-tts/polish.py.
// Хранится в настройках вкладки (localTtsApi.localTtsCfg().style.pit / .mia). Чистые функции.
export const STYLE_DEFAULT = { temperature: 0.9, top_p: 1, bright: 0, loud: true }
export const STYLE_LIMITS = { temperature: [0.3, 1.5, 0.05], top_p: [0.3, 1, 0.05], bright: [0, 12, 0.5] }

/** Готовые наборы для «Пробы»: с них удобно начать */
export const STYLE_PRESETS = [
  { id: 'model', title: 'Как у модели', style: { temperature: 0.9, top_p: 1, bright: 0, loud: true } },
  { id: 'calm', title: 'Спокойно, ровно', style: { temperature: 0.6, top_p: 0.85, bright: 2, loud: true } },
  { id: 'lively', title: 'Живо, с эмоцией', style: { temperature: 1.1, top_p: 1, bright: 3, loud: true } },
  { id: 'bright', title: 'Ярче и громче', style: { temperature: 0.9, top_p: 1, bright: 6, loud: true } },
]

const num = (v, [min, max], d) => { const n = Number(v); return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : d }

/** Любой ввод → полный набор настроек в допустимых пределах */
export function cleanStyle(s) {
  return {
    temperature: num(s?.temperature, STYLE_LIMITS.temperature, STYLE_DEFAULT.temperature),
    top_p: num(s?.top_p, STYLE_LIMITS.top_p, STYLE_DEFAULT.top_p),
    bright: num(s?.bright, STYLE_LIMITS.bright, STYLE_DEFAULT.bright),
    loud: s?.loud !== false,
  }
}

/** Что уходит серверу в /tts: параметры модели — только если отличаются от её собственных (старый сервер лишние поля просто не заметит) */
export function styleBody(s) {
  const c = cleanStyle(s)
  return { ...(c.temperature !== STYLE_DEFAULT.temperature ? { temperature: c.temperature } : {}), ...(c.top_p !== STYLE_DEFAULT.top_p ? { top_p: c.top_p } : {}), bright: c.bright, loud: c.loud }
}

export const sameStyle = (a, b) => JSON.stringify(cleanStyle(a)) === JSON.stringify(cleanStyle(b))
/** Коротко словами: «живость 1.1 · яркость +3 дБ · громкость выровнена» */
export const styleText = s => { const c = cleanStyle(s); return `живость ${c.temperature} · разброс ${c.top_p} · яркость +${c.bright} дБ · громкость ${c.loud ? 'выровнена' : 'как есть'}` }
