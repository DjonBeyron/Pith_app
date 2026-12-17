import { splitKey } from './keyPhrase.js'

// Английский текст репетиции с подсвеченной ключевой фразой модуля (keyPhrase.js; цвет — .plsnKey в dialog-lesson.css). Нет ключа — просто текст.
export default function KeyText({ text, keyPhrase = '' }) {
  return splitKey(text, keyPhrase).map((c, i) => (c.key ? <span key={i} className="plsnKey">{c.text}</span> : c.text))
}
