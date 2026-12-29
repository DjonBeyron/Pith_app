// Место постов в ленте (решение владельца 2026-12-29): пост встаёт после каждых N роликов, по порядку постов. В ранжирование роликов
// не вмешиваемся — посты вставляются в уже готовый список. Роликов мало (на все посты не хватает шагов по N) — шаг уменьшается так,
// чтобы показались все посты (не меньше 1 ролика между постами). Роликов нет — постов в ленте нет (лента показывает своё «пусто»).
// Пост в ленте — псевдо-модуль { id: 'post:<id>', isPost: true, post } с пустыми полями модуля (лента читает их у любого слайда).
export const DEFAULT_EVERY = 3
export const MAX_EVERY = 20
export const POSTS_SETTING = 'feed_posts' // app_settings: { every: N }

export const everyOf = raw => { const n = Math.floor(Number(raw?.every ?? raw)); return Number.isFinite(n) && n >= 1 ? Math.min(MAX_EVERY, n) : DEFAULT_EVERY }
export const postModule = post => ({ id: `post:${post.id}`, isPost: true, post, title: '', titleTranslation: '', wordTranslations: [], lessonIds: [], saveCount: 0, repostCount: 0 })

/** Какие посты видит лента: опубликованные с хотя бы одним слайдом; превью — только админу (другим их не отдаёт и сервер) */
export const visiblePosts = (posts, isAdmin = false) => (Array.isArray(posts) ? posts : []).filter(p => p?.published && p.slides?.length > 0 && (isAdmin || !p.previewOnly))

/** Ролики + посты → список ленты. modules — ролики по порядку ленты; posts — посты по порядку; every — после скольких роликов пост */
export function mixPosts(modules, posts, every = DEFAULT_EVERY) {
  const videos = Array.isArray(modules) ? modules : [], list = Array.isArray(posts) ? posts : []
  if (!videos.length || !list.length) return videos
  const step = Math.max(1, Math.min(everyOf(every), Math.floor(videos.length / list.length) || 1))
  const out = []
  let next = 0
  videos.forEach((m, i) => {
    out.push(m)
    if ((i + 1) % step === 0 && next < list.length) out.push(postModule(list[next++]))
  })
  return out
}
