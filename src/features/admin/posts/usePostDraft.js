import { useCallback, useEffect, useState } from 'react'
import { normalizePost } from '../../posts/postModel.js'
import { isDirty } from './postEdit.js'

// Черновик правок одного поста в редакторе. Несохранённые правки не теряются молча: они лежат на устройстве (localStorage, ключ по id
// поста) и поднимаются при следующем входе в пост (restored); закрытие страницы с правками браузер переспрашивает.
// saved — пост, как он сохранён на сервере. → { draft, dirty, restored, edit(fn), reset(), clear() }
const keyOf = id => `pithy_admin_post_draft_${id}`
const read = id => { try { const v = JSON.parse(localStorage.getItem(keyOf(id)) ?? 'null'); return v && typeof v === 'object' ? v : null } catch { return null } }
const write = (id, v) => { try { if (v) localStorage.setItem(keyOf(id), JSON.stringify(v)); else localStorage.removeItem(keyOf(id)) } catch { /* хранилище недоступно */ } }

export function usePostDraft(saved) {
  const [state, setState] = useState(() => {
    const kept = read(saved.id)
    const draft = kept ? { ...normalizePost(kept), id: saved.id, published: saved.published, previewOnly: saved.previewOnly, sort: saved.sort } : saved
    return { draft, restored: !!kept && isDirty(draft, saved) }
  })
  const dirty = isDirty(state.draft, saved)
  useEffect(() => { write(saved.id, dirty ? state.draft : null) }, [state.draft, dirty, saved.id])
  useEffect(() => {
    if (!dirty) return undefined
    const h = e => { e.preventDefault(); e.returnValue = '' }
    window.addEventListener('beforeunload', h)
    return () => window.removeEventListener('beforeunload', h)
  }, [dirty])

  const edit = useCallback(fn => setState(s => ({ draft: typeof fn === 'function' ? fn(s.draft) : fn, restored: s.restored })), [])
  const reset = useCallback(() => { write(saved.id, null); setState({ draft: saved, restored: false }) }, [saved])
  const settle = useCallback(() => setState(s => ({ ...s, restored: false })), [])
  return { draft: state.draft, dirty, restored: state.restored && dirty, edit, reset, settle }
}
