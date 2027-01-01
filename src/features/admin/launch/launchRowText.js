// Короткая подпись условия наполнения в строке вкладки «Запуск»: сколько есть и сколько нужно. Чистая функция.
/** Коротко: сколько есть и сколько нужно */
export function rowShort(r) {
  if (r.status === 'nodata' || r.have == null) return 'нет данных'
  if (r.id === 'intro') return r.have ? (r.soft ? 'готова · стоит поправить' : 'готова') : 'не готова'
  if (r.kind === 'bool') return r.have ? 'включены' : `выключено: ${r.missing}`
  if (r.need == null) return String(r.have)
  if (r.kind === 'percent') return r.ok ? `${r.have}%` : `${r.have}% из ${r.need}%`
  if (r.limit === 'max') return r.ok ? String(r.have) : `есть ${r.have}, нужно ${r.need}`
  return `есть ${r.have} из ${r.need}`
}
