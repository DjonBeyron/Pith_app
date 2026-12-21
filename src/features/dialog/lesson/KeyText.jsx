import { markText } from './markPlan.js'

// Текст репетиции с одним выделенным словом (markPlan.js). side 0 — английский (акцент, в пилюлях с подчёркиванием одной сплошной линией), 1 — перевод (приглушённый оттенок того же цвета).
export default function KeyText({ text, mark = '', side = 0 }) {
  return markText(text, mark).map((c, i) => (c.mark ? <span key={i} className={side ? 'plsnMk plsnMk--ru' : 'plsnMk'}>{c.text}</span> : c.text))
}
