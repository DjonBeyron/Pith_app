// Очистка «корзины» озвучки (dialogVoiceStore.js) при записи диалога в урок: с сервера (R2) удаляются адреса, которых НЕТ в записанной карте dialog.voice,
// и только если карта непустая (диалог записан со свежей озвучкой). Не удалось удалить — адрес остаётся в корзине до следующей записи. Ошибки не бросает.
import { loadVoiceTrash, saveVoiceTrash } from './dialogVoiceStore.js'
import { deleteFromR2 } from '../../shared/lib/r2.js'
import { dbg } from '../../shared/lib/debug.js'

export async function purgeVoiceTrash(dialog, { load = loadVoiceTrash, save = saveVoiceTrash, remove = deleteFromR2 } = {}) {
  try {
    const voice = dialog?.voice
    if (!dialog?.id || !voice || typeof voice !== 'object' || !Object.keys(voice).length) return { removed: 0, left: 0 }
    const used = new Set(Object.values(voice).map(v => v?.url).filter(Boolean))
    const trash = await load(dialog)
    const rest = []; let removed = 0
    for (const url of trash) {
      if (used.has(url)) continue // файл ещё в карте — не удаляем и из корзины убираем
      try { await remove(url); removed++ } catch (e) { rest.push(url); dbg('[R2 WARN] voice trash delete failed', url, e?.message) }
    }
    if (trash.length) await save(dialog, rest)
    return { removed, left: rest.length }
  } catch (e) { dbg('[R2 WARN] voice trash purge', e?.message); return { removed: 0, left: 0 } }
}
