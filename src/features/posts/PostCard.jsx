import { useEffect, useMemo, useRef, useState } from 'react'
import PostPage from './PostPage.jsx'
import { playPost, stopPost } from './postAudio.js'
import { POST_TEXTS as T, fill } from './postTexts.js'

// Карточка поста — карусель страниц (свайп вбок, точки снизу, счётчик «1/3»). Одна и та же в ленте (PostFeedSlide) и в живом
// предпросмотре конструктора. Свайп — родной скролл браузера со снапом (без своих кадров и таймеров); номер страницы считается
// по событию скролла и только у активной карточки (у поста вне экрана слушателей нет).
//  • full — рисовать все страницы (пост рядом с экраном); иначе только первую;
//  • resolve(en) → адрес озвучки фразы | null (лента — из общей библиотеки слов, конструктор — из своей свежей);
//  • active — пост на экране: ушёл с экрана — звук гаснет.
export default function PostCard({ post, active = true, full = true, resolve }) {
  const trackRef = useRef(null)
  const [page, setPage] = useState(0)
  const [open, setOpen] = useState(() => new Set())
  const [playing, setPlaying] = useState(null)
  const total = post.slides.length
  const at = Math.min(page, Math.max(0, total - 1))

  useEffect(() => { if (!active) { stopPost(); setPlaying(null) } }, [active]) // eslint-disable-line react-hooks/set-state-in-effect -- ответ на уход с экрана
  useEffect(() => () => stopPost(), [])

  const ctx = useMemo(() => ({
    mode: post.showTranslation, open, playing,
    tap(id, en) {
      setOpen(prev => (prev.has(id) ? prev : new Set(prev).add(id)))
      const url = resolve?.(en)
      if (!url) return
      setPlaying(id)
      playPost(url, () => setPlaying(p => (p === id ? null : p)))
    },
  }), [post.showTranslation, open, playing, resolve])

  const onScroll = e => { const el = e.currentTarget, n = Math.round(el.scrollLeft / Math.max(1, el.clientWidth)); if (n !== page) setPage(n) }
  const go = n => { const el = trackRef.current; el?.scrollTo?.({ left: n * el.clientWidth, behavior: 'smooth' }) }

  return (
    <div className="postCard" data-testid="post-card" data-page={at}>
      <div className="postTrack" ref={trackRef} onScroll={active ? onScroll : undefined} data-testid="post-track">
        {post.slides.map((s, i) => (
          <div className="postPage" key={i} data-testid="post-page" data-type={s.type}>
            {(full || i === 0) && <PostPage slide={s} index={i} ctx={ctx} />}
          </div>
        ))}
      </div>
      {total > 1 && (
        <div className="postNav">
          <div className="postDots">
            {post.slides.map((_, i) => (
              <button key={i} type="button" className={i === at ? 'postDot postDot--on' : 'postDot'} onClick={() => go(i)} aria-label={fill(T.dotAria, { n: i + 1, total })} data-testid="post-dot" />
            ))}
          </div>
          <span className="postCount" data-testid="post-count">{at + 1}/{total}</span>
        </div>
      )}
    </div>
  )
}
