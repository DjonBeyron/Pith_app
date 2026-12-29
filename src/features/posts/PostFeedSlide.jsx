import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import PostCard from './PostCard.jsx'
import PostQuiz from './PostQuiz.jsx'
import { stopPost } from './postAudio.js'
import { gameOf, audioOf } from './postCheck.js'
import { phrasesOf } from './postModel.js'
import { POST_TEXTS as T } from './postTexts.js'
import { listWordAudio, cachedWordAudio } from '../../shared/lib/wordAudio/wordAudioApi.js'
import { lazyRetry } from '../../shared/lib/lazyRetry.js'
import '../../styles/posts.css'

// Слайд ленты «пост» (между роликами — postFeedMix.js): карточка-карусель и кнопка игры под ней. Видео, фразы со спойлером, HUD,
// «Ловли» и проверок слов здесь нет — компонент их не монтирует.
// Производительность (CLAUDE.md): пост вне экрана — только разметка первой страницы: ни звука, ни таймеров, ни наблюдателей, ни
// слушателей; библиотека озвучки — общий кэш приложения (один запрос на всех), слайд на неё не подписывается, а читает в момент тапа.
//  • introLock — замок знакомства (features/intro): пост листается и звучит, кнопки игры нет (игры до первой игры с Питом закрыты);
//  • onLock — пока открыта игра, лента не листается (как у «Ловли слов»).
const PostGameOverlay = lazy(() => lazyRetry(() => import('./PostGameOverlay.jsx'), 'post-game'))
const resolve = en => audioOf(en, cachedWordAudio())

export default function PostFeedSlide({ module: mod, active = false, near = false, tabVisible = true, gradIdx = 0, introLock = false, onLock }) {
  const post = mod.post
  const on = active && tabVisible
  const [game, setGame] = useState(null) // null | { kind: 'quiz' | 'race', words, items }
  const [quizOpen, setQuizOpen] = useState(false)
  useEffect(() => { if (near || active) listWordAudio() }, [near, active]) // общий кэш: к тапу по фразе адреса озвучки уже есть
  const wasOn = useRef(false) // звук и игру гасит только пост, который сам был на экране (соседний пост при монтировании чужой звук не трогает)
  useEffect(() => { if (!on && wasOn.current) { stopPost(); setGame(null); setQuizOpen(false) } wasOn.current = on }, [on]) // пост ушёл с экрана
  useEffect(() => () => { if (wasOn.current) stopPost() }, [])
  const playing = on && (quizOpen || game?.kind === 'race')
  useEffect(() => { if (!playing) return undefined; onLock?.(true); return () => onLock?.(false) }, [playing]) // eslint-disable-line react-hooks/exhaustive-deps -- onLock стабилен

  const canPlay = !introLock && gameOf(post, null).kind !== 'none'
  const pool = useMemo(() => phrasesOf(post).map(p => p.ru).filter(Boolean), [post])
  const openGame = useCallback(async () => {
    stopPost()
    const g = gameOf(post, cachedWordAudio() ?? await listWordAudio())
    if (g.kind === 'none') return
    setGame(g)
    if (g.kind === 'quiz') setQuizOpen(true)
  }, [post])

  return (
    <section className={`feedSlide feedGrad${gradIdx} postSlide`} data-post={post.id} data-testid="post-slide">
      <div className="postSlideBody">
        <div className="postSlideLabel">{T.feedLabel}</div>
        <PostCard post={post} active={on} full={active || near} resolve={resolve} />
        {post.showTranslation === 'tap' && <p className="postSlideHint">{T.tapHint}</p>}
        {canPlay && <button type="button" className="postPlayBtn" onClick={openGame} aria-label={T.playAria} data-testid="post-play">{T.playBtn}</button>}
      </div>
      {game?.kind === 'quiz' && <PostQuiz open={quizOpen} items={game.items} pool={pool} seed={post.id} resolve={resolve} onClose={() => setQuizOpen(false)} />}
      {game?.kind === 'race' && on && (
        <Suspense fallback={null}><PostGameOverlay words={game.words} seed={post.id} onClose={() => setGame(null)} /></Suspense>
      )}
    </section>
  )
}
