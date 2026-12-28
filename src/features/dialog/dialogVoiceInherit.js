// Унаследованная озвучка: у копии финала (сменили id, «Копия как новый») карта voice остаётся рабочей — реплики звучат сразу, — но её записи помечены inherited:
// файлы принадлежат оригиналу, поэтому переозвучка и сброс в копии НЕ кладут их адреса в корзину на удаление (dialogVoice.voiceDialog, DialogVoiceBlock). Чистые функции.

/** Все записи карты пометить унаследованными → новая карта */
export const markInherited = voice => Object.fromEntries(Object.entries(voice && typeof voice === 'object' ? voice : {}).map(([k, v]) => [k, v && typeof v === 'object' && v.url ? { ...v, inherited: true } : v]))

/** Адреса, которые этот финал вправе отправить на удаление: свои, не унаследованные */
export const ownUrls = voice => Object.values(voice && typeof voice === 'object' ? voice : {}).filter(v => v?.url && !v.inherited).map(v => v.url)

/** Оставить в карте только реплики диалога (keys — ключи collectVoiceLines): чужие и устаревшие записи в урок не пишутся и не прогреваются */
export const pruneVoice = (voice, keys) => { const keep = new Set(keys); return Object.fromEntries(Object.entries(voice && typeof voice === 'object' ? voice : {}).filter(([k]) => keep.has(k))) }
