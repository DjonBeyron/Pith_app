import { useEffect, useMemo, useRef, useState } from 'react'
import { loadFeedPosts, cachedFeedPosts } from '../../shared/api/postsApi.js'
import { useAdmin } from '../../app/AdminContext.jsx'
import { normalizePost } from './postModel.js'
import { mixPosts, everyOf, visiblePosts } from './postFeedMix.js'

// Посты в ленте: один общий запрос (shared/api/postsApi.loadFeedPosts) и вставка постов между роликами (postFeedMix.mixPosts).
// modules — готовый список роликов ленты (после ранжирования и фильтра). Превью-посты видит только админ (и RLS их другим не отдаёт).
// Обновление — как у модулей: тихо, при возврате в ленту (админ опубликовал пост и вернулся). Таблицы нет / нет сети — список роликов как был.
export function useFeedPosts(modules, visible = true) {
  const { isAdmin } = useAdmin()
  const [data, setData] = useState(() => cachedFeedPosts())
  const was = useRef(false)
  useEffect(() => {
    if (!visible) { was.current = false; return undefined }
    let live = true
    loadFeedPosts({ force: !was.current && !!cachedFeedPosts() }).then(d => { if (live) setData(d) })
    was.current = true
    return () => { live = false }
  }, [visible])
  const posts = useMemo(() => visiblePosts((data?.rows ?? []).map(normalizePost), isAdmin), [data, isAdmin])
  return useMemo(() => mixPosts(modules, posts, everyOf(data?.setting)), [modules, posts, data])
}
