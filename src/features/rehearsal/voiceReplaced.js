import { deleteFromR2 } from '../../shared/lib/r2.js'
import { dbg } from '../../shared/lib/debug.js'

// Чистка хранилища после переозвучки: прежний файл реплики стирается из R2 только ПОСЛЕ того, как запись с новым адресом сохранена в настройки (иначе при сбое записи реплика осталась бы без файла).
// Стирается адрес, которого больше нет НИ В ОДНОЙ записи сохранённой карты (общий файл у двух реплик остаётся), и только если он сменился. Сбой удаления не роняет прогон — пишется в журнал, файл-сирота остаётся в R2.
// Игрок читает адреса из настроек (getCatLines, без вшитой копии в сборке), так что после записи новой карты старый файл уже никому не нужен; открытая в этот момент игра может ещё держать прежний адрес в кэше сессии.

/** Адреса озвучки, оставшиеся в сохранённой карте реплик ({ lines: { id: { url } } } или { ключ: { url } }) */
export const usedUrls = map => Object.values(map?.lines ?? map ?? {}).map(l => l?.url).filter(Boolean)

/** Стереть прежние адреса before, которых нет в stillUsed. → число удалённых; remove подставляется в тестах */
export async function dropReplaced(before, stillUsed, remove = deleteFromR2) {
  const keep = new Set(stillUsed)
  let n = 0
  for (const url of new Set((before ?? []).filter(Boolean))) {
    if (keep.has(url)) continue
    try { await remove(url); n++ } catch (e) { dbg('[R2] прежняя озвучка не удалена', url, e?.message || e) }
  }
  return n
}
