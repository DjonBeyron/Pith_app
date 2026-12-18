// Слух урока: слушатель фраз игры «Встряхни память» (pitrace/racePhraseListener.js — Vosk, микрофон игры; стенд подставляет свой). Слушает ТОЛЬКО выбранную пилюлю (onWord — слова по мере речи,
// onPhrase — фраза сказана); пилюля не выбрана — слушает все варианты и сообщает onStray (ученик говорит, не выбрав: Пит попросит сначала выбрать). Пока говорит Пит (mute) — ничего не считается.
// Слуха нет (нет микрофона / модели) — onOff: урок идёт касаниями.
import { phraseListen } from '../../pitrace/racePhraseListener.js'

export const wordsOf = text => String(text ?? '').toLowerCase().split(/\s+/).map(t => t.replace(/^[^\p{L}\p{N}']+|[^\p{L}\p{N}']+$/gu, '')).filter(Boolean)

export function createLessonHear({ listen = phraseListen, onWord = () => {}, onPhrase = () => {}, onStray = () => {}, onOff = () => {}, onLevel = () => {} } = {}) {
  let l = null, muted = true, picked = -1, off = false, held = false, last = null
  const idx = key => Number(String(key).slice(1))
  function ensure(phrases) {
    last = phrases
    if (off || held) return
    if (l) { l.setPhrases(phrases); return }
    try {
      l = listen({
        phrases, isHeld: () => muted, // говорит Пит: слушатель сам не копит услышанное (его голос из динамика — не ученик)
        onWord: e => { if (muted) return; const i = idx(e.phraseKey); if (picked < 0) { if (!e.draft) onStray(i) } else if (i === picked) onWord(e.index, !!e.draft) },
        onPhrase: e => { if (muted) return; const i = idx(e.phraseKey); if (picked < 0) onStray(i, true); else if (i === picked) onPhrase(i) },
        onError: why => { off = true; try { l?.stop() } catch { /* уже стоит */ } l = null; onOff(why) },
        onLevel: (rms, held) => { if (!muted && !held) onLevel(rms) },
      })
    } catch (e) { off = true; l = null; onOff(String(e?.message ?? e)) }
  }
  return {
    /** Что слушаем: варианты шага и номер выбранной пилюли (−1 — не выбрана) */
    arm(pills, pick = -1) {
      picked = pick
      ensure(pills.map((p, i) => ({ key: `p${i}`, words: wordsOf(p.en) })).filter((p, i) => p.words.length && (pick < 0 || i === pick)))
    },
    /** Пит говорит (true) / договорил (false): после его речи услышанное забывается */
    mute(on) { muted = !!on; if (!on) { try { l?.reset() } catch { /* слушателя нет */ } } },
    stop() { muted = true; try { l?.stop() } catch { /* уже стоит */ } l = null },
    /** Окно комментария к логам (диктовка iPhone): слушатель остановлен, микрофон отпущен; закрыли — слушаем то же снова */
    hold(on) { held = !!on; if (held) { try { l?.stop() } catch { /* уже стоит */ } l = null } else if (last && !off) ensure(last) },
    isOff: () => off,
  }
}
