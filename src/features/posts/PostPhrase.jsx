import { Volume2 } from 'lucide-react'
import { POST_TEXTS as T, fill } from './postTexts.js'

// Живая фраза поста: кнопка с английским текстом и переводом под ним. Тап — звук (голос Пита) и, если перевод открывается
// по нажатию, показ перевода. ctx — общее состояние карточки (PostCard): { mode, open (Set открытых), playing (id), tap(id, en) }.
export default function PostPhrase({ id, en, ru, ctx, size = 'm' }) {
  if (!en) return null
  const shown = ctx.mode === 'always' || ctx.open.has(id)
  return (
    <button
      type="button" className={`postPh postPh--${size}${ctx.playing === id ? ' postPh--on' : ''}`} onClick={() => ctx.tap(id, en)}
      aria-label={fill(T.sayAria, { en })} data-testid="post-phrase" data-id={id}
    >
      <span className="postPhEn">{en}<Volume2 className="postPhIcon" size={14} aria-hidden="true" /></span>
      {ru && (shown
        ? <span className="postPhRu" data-testid="post-ru">{ru}</span>
        : <span className="postPhRu postPhRu--hidden" data-testid="post-ru-hidden">{T.ruHidden}</span>)}
    </button>
  )
}
