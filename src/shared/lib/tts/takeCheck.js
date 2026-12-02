// Автопроверка одного дубля озвучки (решение владельца 2026-12-02: «система должна отрабатывать автоматом»). Чистая функция: сэмплы записи + текст + разметка слов от ElevenLabs → оценка и список проблем по-русски.
// Что проверяется и зачем:
//  • темп — секунд звука на букву (только у реплик от 12 букв): дубль, сказанный заметно быстрее или медленнее обычного, отбрасывается;
//  • лишний звук по краям — голос ДО первого слова или ПОСЛЕ последнего (по разметке слов): так ловится «обрывок соседней реплики» и случайные вздохи;
//  • тишина по краям — слишком длинная пауза в начале или хвост в конце;
//  • громкость — перегруз (пик у потолка) и слишком тихая запись;
//  • высота голоса — конец утверждения не должен идти вверх; голос не должен быть заметно выше или ниже обычного для этого диктора (ref — «обычные» значения, копятся из принятых дублей, voiceTakes.js).
// score — сумма штрафов (меньше — лучше), по ней выбирается лучший дубль; ok — нет грубых проблем. Все пороги — в CHECK (одно место, справка для админа — admin/speech/voiceGuideText.js).
import { pitchOf } from './pitchTrack.js'

export const CHECK = {
  paceLow: 0.035, paceHigh: 0.14, // секунд на букву без эталона: грубые границы человеческой речи
  paceMinLetters: 12,             // короче — темп не проверяем
  paceDrift: 0.25,                // с эталоном: темп отличается от обычного больше чем на четверть
  edgePadSec: 0.12,               // запас вокруг первого и последнего слова
  edgeRel: 0.25,                  // звук вне слов громче 25 % средней громкости речи — «лишний звук»
  headMaxSec: 0.45, tailMaxSec: 0.9,
  peakMax: 0.985, rmsMinDb: -36,
  endRise: 1.12,                  // конец утверждения выше обычной высоты на 12 % — «идёт вверх»
  pitchDrift: 0.12,               // обычная высота отличается от эталона больше чем на 12 %
}

const rms = (s, a, b) => { let e = 0, n = 0; for (let i = Math.max(0, a); i < Math.min(s.length, b); i++) { e += s[i] * s[i]; n++ } return n ? Math.sqrt(e / n) : 0 }
const letters = text => (String(text ?? '').match(/[\p{L}\p{N}]/gu) ?? []).length
const isQuestion = text => /\?\s*$/.test(String(text ?? '').trim())

/** Где в записи звук: [начало, конец] в секундах по порогу 5 % от пика громкости окна 10 мс */
export function soundSpan(samples, rate) {
  const w = Math.max(1, Math.round(rate / 100)), lv = []
  for (let at = 0; at < samples.length; at += w) lv.push(rms(samples, at, at + w))
  const top = Math.max(0, ...lv), on = lv.map(x => x >= top * 0.05 && top > 0)
  const a = on.indexOf(true), b = on.lastIndexOf(true)
  return a < 0 ? null : { from: (a * w) / rate, to: ((b + 1) * w) / rate }
}

/**
 * @param {{ samples: Float32Array, rate: number, text: string, wordTimings?: Array<{ t: number, e?: number }>, ref?: { medianHz?: number, pace?: number } | null }} take
 * @returns {{ ok: boolean, score: number, problems: string[], metrics: object }}
 */
export function checkTake({ samples, rate, text, wordTimings = [], ref = null, expressive = false }) { // expressive — пафосная манера (Мия): размашистая интонация и подъём в конце для неё норма, за них не штрафуем
  const problems = [], hard = []
  let score = 0
  const bad = (msg, pts, grave = false) => { problems.push(msg); score += pts; if (grave) hard.push(msg) }
  const total = samples.length / rate
  const span = soundSpan(samples, rate)
  if (!span) return { ok: false, score: 100, problems: ['в записи тишина'], metrics: { sec: +total.toFixed(2) } }
  const first = wordTimings[0]?.t ?? span.from, last = wordTimings.at(-1)?.e ?? wordTimings.at(-1)?.t ?? span.to
  const speech = rms(samples, Math.round(first * rate), Math.round(last * rate)) || rms(samples, 0, samples.length)
  const n = letters(text), pace = n ? (span.to - span.from) / n : 0

  const long = n >= CHECK.paceMinLetters // у реплики в одно-два слова («Мимо», «Отлично») секунд на букву всегда больше — темп по ней не судим
  if (!long) { /* темп не проверяем */ } else if (ref?.pace > 0 && pace > 0) { const d = pace / ref.pace - 1; if (Math.abs(d) > CHECK.paceDrift) bad(d > 0 ? 'сказано заметно медленнее обычного' : 'сказано заметно быстрее обычного', 3 + Math.abs(d) * 10, true); else score += Math.abs(d) * 4 }
  else if (pace && (pace < CHECK.paceLow || pace > CHECK.paceHigh)) bad(pace < CHECK.paceLow ? 'сказано слишком быстро' : 'сказано слишком медленно', 4, true)

  const before = rms(samples, 0, Math.round((first - CHECK.edgePadSec) * rate)), after = rms(samples, Math.round((last + CHECK.edgePadSec) * rate), samples.length)
  if (wordTimings.length && speech > 0) {
    if (before > speech * CHECK.edgeRel) bad('лишний звук перед первым словом', 5, true)
    if (after > speech * CHECK.edgeRel) bad('лишний звук после последнего слова', 5, true)
  }
  if (span.from > CHECK.headMaxSec) bad('длинная тишина в начале', 1)
  if (total - span.to > CHECK.tailMaxSec) bad('длинная тишина в конце', 1)

  let peak = 0
  for (let i = 0; i < samples.length; i++) { const v = Math.abs(samples[i]); if (v > peak) peak = v }
  const db = speech > 0 ? 20 * Math.log10(speech) : -Infinity
  if (peak >= CHECK.peakMax) bad('перегруз: звук упирается в потолок', 3, true)
  if (db < CHECK.rmsMinDb) bad('запись слишком тихая', 2)

  const p = pitchOf(samples, rate)
  if (p.medianHz) {
    if (expressive) { /* интонацию не судим */ } else if (!isQuestion(text) && p.endRatio > CHECK.endRise) bad('конец фразы идёт вверх, как у вопроса', 3 + (p.endRatio - CHECK.endRise) * 10)
    else if (!isQuestion(text)) score += Math.max(0, p.endRatio - 1) * 4 // чем ровнее опускается конец, тем лучше
    if (ref?.medianHz > 0 && !expressive) { const d = p.medianHz / ref.medianHz - 1; if (Math.abs(d) > CHECK.pitchDrift) bad(d > 0 ? 'голос заметно выше обычного' : 'голос заметно ниже обычного', 3 + Math.abs(d) * 10); else score += Math.abs(d) * 6 }
  }
  return { ok: !hard.length, score: +score.toFixed(2), problems, metrics: { sec: +total.toFixed(2), short: !long, pace: +pace.toFixed(4), db: Number.isFinite(db) ? +db.toFixed(1) : null, peak: +peak.toFixed(3), medianHz: p.medianHz, endRatio: p.endRatio, head: +span.from.toFixed(2), tail: +(total - span.to).toFixed(2) } }
}
