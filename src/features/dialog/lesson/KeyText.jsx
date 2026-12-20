import { markText } from './pairColors.js'

// Текст репетиции с подсветкой: ключевая фраза модуля — одним сплошным куском с единой линией подчёркивания (keyPhrase.js; цвет — .plsnKey в dialog-lesson.css),
// слова цветных пар — своим цветом (pairColors.js; side 0 — английский текст, 1 — русский). Нет ключа и пар — просто текст.
export default function KeyText({ text, keyPhrase = '', pairs = [], side = 0 }) {
  return markText(text, { key: keyPhrase, pairs, side }).map((c, i) => (c.key ? <span key={i} className="plsnKey">{c.text}</span> : c.c >= 0 ? <span key={i} className="plsnPc" data-c={c.c}>{c.text}</span> : c.text))
}
