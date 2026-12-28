// Очистка «корзины» озвучки (dialogVoiceStore.js) при записи диалога в урок: с сервера (R2) удаляются адреса, которых НЕТ в записанной карте dialog.voice,
// и только если карта непустая (диалог записан со свежей озвучкой). Не удалось удалить — адрес остаётся в корзине до следующей записи. Ошибки не бросает.
// Чужое не удаляется НИКОГДА: адрес, на который ссылается финал другого урока или карта озвучки другого id (dialogOthers.js — копия финала делит файлы с оригиналом),
// из корзины убирается без удаления; не удалось это проверить (сбой запроса) — не удаляется ничего, корзина остаётся как была.
import { loadVoiceTrash, saveVoiceTrash } from './dialogVoiceStore.js'
import { foreignVoiceUrls } from './dialogOthers.js'
import { deleteFromR2 } from '../../shared/lib/r2.js'
import { dbg } from '../../shared/lib/debug.js'

export async function purgeVoiceTrash(dialog, { lessonId = null, load = loadVoiceTrash, save = saveVoiceTrash, remove = deleteFromR2, foreign = foreignVoiceUrls } = {}) {
  try {
    const voice = dialog?.voice
    if (!dialog?.id || !voice || typeof voice !== 'object' || !Object.keys(voice).length) return { removed: 0, left: 0 }
    const used = new Set(Object.values(voice).map(v => v?.url).filter(Boolean))
    const trash = await load(dialog)
    if (!trash.length) return { removed: 0, left: 0 }
    let others
    try { others = await foreign(dialog, lessonId) } catch (e) { dbg('[R2 WARN] voice trash: чужие адреса не прочитаны — ничего не удаляю', e?.message); return { removed: 0, left: trash.length } }
    const rest = []; let removed = 0, kept = 0
    for (const url of trash) {
      if (used.has(url)) continue // файл ещё в карте — не удаляем и из корзины убираем
      if (others.has(url)) { kept++; continue } // файл нужен другому финалу — не удаляем, из корзины убираем
      try { await remove(url); removed++ } catch (e) { rest.push(url); dbg('[R2 WARN] voice trash delete failed', url, e?.message) }
    }
    await save(dialog, rest)
    return { removed, left: rest.length, ...(kept ? { kept } : {}) }
  } catch (e) { dbg('[R2 WARN] voice trash purge', e?.message); return { removed: 0, left: 0 } }
}
