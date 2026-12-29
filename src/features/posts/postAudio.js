// Звук живых фраз поста: ОДИН элемент <audio> на всё приложение (а не по одному на фразу или пост) — пост вне экрана ничего не держит.
// playPost(url, onEnd) — сыграть (прежний звук обрывается, его onEnd зовётся); stopPost() — тишина (пост ушёл с экрана, открылась игра).
let el = null, end = null

function done() { const fn = end; end = null; fn?.() }

export function playPost(url, onEnd = null) {
  if (!url || typeof Audio === 'undefined') { onEnd?.(); return }
  if (!el) { el = new Audio(); el.preload = 'auto'; el.addEventListener('ended', done); el.addEventListener('error', done) }
  el.pause(); done()
  end = onEnd
  el.src = url
  const p = el.play()
  if (p?.catch) p.catch(() => done())
}

export function stopPost() {
  if (el) el.pause()
  done()
}
