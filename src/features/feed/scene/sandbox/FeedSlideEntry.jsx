import FeedSlide from '../../FeedSlide.jsx'
import SandboxSlide from './SandboxSlide.jsx'
import PostFeedSlide from '../../../posts/PostFeedSlide.jsx'
import IntroFeedSlide from '../../../intro/feed/IntroFeedSlide.jsx'

// Вход для слайда ленты: модуль-песочница (mod.isSandbox) — своё облегчённое тело, пост (mod.isPost, features/posts) — карточка
// поста, остальные — обычный FeedSlide без изменений. Вынесено отдельно, чтобы не раздувать FeedSlide/FeedTab (они на пределе размера).
export default function FeedSlideEntry(props) {
  if (props.module?.isIntro) return <IntroFeedSlide {...props} /> // слайд Пита (знакомство, features/intro/feed)
  if (props.module?.isPost) return <PostFeedSlide {...props} />
  return props.module?.isSandbox ? <SandboxSlide {...props} /> : <FeedSlide {...props} />
}
