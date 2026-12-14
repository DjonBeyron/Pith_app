// «Как звучит» голос при озвучке на ПК — настройки поверх пресета (владелец 2026-12-11: «выбирать доп. параметры… и сохранить для Пита или Мии»). Настроение текстом модель клонирования не принимает
// (оно берётся из образца), зато есть: живость интонации (temperature модели), разброс (top_p), яркость (подъём верхних частот, дБ) и выравнивание громкости — сервер: tools/local-tts/polish.py.
// У каждого движка свои числа «как у модели» и пределы: eng — 'qwen' (Qwen3-TTS) или 'moss' (MOSS-TTS v1.5). Хранится в настройках движка (localTtsApi.localTtsCfg(eng).style.pit / .mia). Чистые функции.
export const STYLE = {
  qwen: {
    def: { temperature: 0.9, top_p: 1, bright: 0, loud: true },
    limits: { temperature: [0.3, 1.5, 0.05], top_p: [0.3, 1, 0.05], bright: [0, 12, 0.5] },
    presets: [
      { id: 'model', title: 'Как у модели', style: { temperature: 0.9, top_p: 1, bright: 0, loud: true } },
      { id: 'calm', title: 'Спокойно, ровно', style: { temperature: 0.6, top_p: 0.85, bright: 2, loud: true } },
      { id: 'lively', title: 'Живо, с эмоцией', style: { temperature: 1.1, top_p: 1, bright: 3, loud: true } },
      { id: 'bright', title: 'Ярче и громче', style: { temperature: 0.9, top_p: 1, bright: 6, loud: true } },
    ],
  },
  moss: {
    def: { temperature: 1.7, top_p: 0.8, bright: 0, loud: true, pause: 0.3 }, // pause — паузы длиннее сжимаются до стольких секунд (0 — не трогать): модель тянет тишину у знаков препинания
    limits: { temperature: [0.8, 2.4, 0.05], top_p: [0.3, 1, 0.05], bright: [0, 12, 0.5], pause: [0, 1, 0.05] },
    presets: [
      { id: 'model', title: 'Как у модели', style: { temperature: 1.7, top_p: 0.8, bright: 0, loud: true, pause: 0.3 } },
      { id: 'calm', title: 'Спокойно, ровно', style: { temperature: 1.2, top_p: 0.8, bright: 0, loud: true, pause: 0.3 } },
      { id: 'lively', title: 'Живо, с эмоцией', style: { temperature: 2, top_p: 0.9, bright: 0, loud: true, pause: 0.3 } },
      { id: 'tuned', title: 'Для дообученной', style: { temperature: 1.2, top_p: 1, bright: 0, loud: true, pause: 0.3 } }, // так пробует дообученную модель сам MOSS-TTS
    ],
  },
}
export const STYLE_DEFAULT = STYLE.qwen.def
export const STYLE_LIMITS = STYLE.qwen.limits
export const STYLE_PRESETS = STYLE.qwen.presets

const num = (v, [min, max], d) => { const n = Number(v); return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : d }
const spec = eng => STYLE[eng] ?? STYLE.qwen

/** Любой ввод → полный набор настроек в допустимых пределах движка */
export function cleanStyle(s, eng = 'qwen') {
  const { def, limits } = spec(eng)
  return { temperature: num(s?.temperature, limits.temperature, def.temperature), top_p: num(s?.top_p, limits.top_p, def.top_p), bright: num(s?.bright, limits.bright, def.bright), loud: s?.loud !== false, ...(limits.pause ? { pause: num(s?.pause, limits.pause, def.pause) } : {}) }
}

/** Что уходит серверу в /tts: параметры модели — только если отличаются от её собственных (старый сервер лишние поля просто не заметит) */
export function styleBody(s, eng = 'qwen') {
  const c = cleanStyle(s, eng), { def } = spec(eng)
  return { ...(c.temperature !== def.temperature ? { temperature: c.temperature } : {}), ...(c.top_p !== def.top_p ? { top_p: c.top_p } : {}), bright: c.bright, loud: c.loud, ...(c.pause != null ? { pause: c.pause } : {}) }
}

export const sameStyle = (a, b, eng = 'qwen') => JSON.stringify(cleanStyle(a, eng)) === JSON.stringify(cleanStyle(b, eng))
/** Коротко словами: «живость 1.1 · яркость +3 дБ · громкость выровнена» */
export const styleText = (s, eng = 'qwen') => { const c = cleanStyle(s, eng); return `живость ${c.temperature} · разброс ${c.top_p} · яркость +${c.bright} дБ · громкость ${c.loud ? 'выровнена' : 'как есть'}${c.pause != null ? ` · паузы ${c.pause ? `до ${c.pause} с` : 'как есть'}` : ''}` }
