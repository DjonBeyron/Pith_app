// Результаты этапа 2 «Фразы» игры «Встряхнём память» (CONCEPT_RACE.md, «Этап 2» → «Лента и круги»): события ходов в состоянии гонки (raceState.js: s.phrases — список событий) и всё, что из них
// считает итог: вклад во точность слов фразы (raceAccuracy.js), слабые фразы (✓ / ✗ хода), слова фраз, которых не было в «Конвейере слов». Круг один (sid phrases2, round 2): круг 1 «Пойми» вырезан (владелец 2026-11-24).
// Событие: { t: 'phrase', phraseKey, text, ru, words (ключи слов фразы), round (всегда 2: имя круга осталось прежним), mode ('say'), pass (круг «Скажи»: 1 — по словам, 2 — без остановок), ok, late, confusedWith (key), confusedText, ratio, clean,
// smooth / maxPause (проход 2: без остановок, наибольшая пауза между словами, мс) }. Счёт «Фразы N/M» — по ходам: оба прохода «Скажи» — два хода. Чистые функции без React.
import { normText } from '../player/modules/rotate-phone/wordLaneRecipe.js'
import { weakTone } from './raceWeak.js'
import { phraseUnits } from './racePhrasePasses.js'

export const PHRASE_CLEAN = 1    // фраза верно и чисто (все слова)
export const PHRASE_UNCLEAN = 0.6 // верно, но слово пропущено
export const PHRASE_WEAK = 2     // слабость слова за каждую неудачу во фразе (как ошибка первого круга «Пинг-понга»)

/** Итог хода сцены (rep с rep.res) → событие фразы; нечего записать — null */
export function phraseEvent(kind, rep) {
  if (!rep?.phraseKey || !['win', 'miss', 'fail'].includes(kind)) return null
  const r = rep.res ?? {}
  const confusedWith = kind === 'miss' ? r.confusedWith ?? null : null
  return {
    t: 'phrase', phraseKey: rep.phraseKey, text: rep.text, ru: rep.ru ?? '', words: rep.words ?? [], round: rep.round ?? 2, mode: rep.mode,
    ok: kind === 'win', late: kind === 'win' && !!r.late, confusedWith, confusedText: confusedWith ? rep.cands?.find(c => c.key === confusedWith)?.text ?? confusedWith : null,
    ratio: Number.isFinite(r.ratio) ? r.ratio : kind === 'win' ? 1 : 0, clean: kind === 'win' && r.clean !== false,
    ...(rep.pass ? { pass: rep.pass } : {}), ...(rep.pass === 2 ? { smooth: kind === 'win' && r.smooth !== false, maxPause: r.maxPause ?? null } : {}),
  }
}

/** Редюсер: событие фразы в состояние (s.phrases — по порядку ходов) */
export const phraseStep = (s, ev) => ({ state: { ...s, phrases: [...(s.phrases ?? []), ev] } })

/** Оценка события для слова: чисто 1, нечисто 0,6, промах 0 */
export const phraseEventScore = e => (!e?.ok ? 0 : e.clean ? PHRASE_CLEAN : PHRASE_UNCLEAN)

const hasWord = (e, text) => (e.words ?? []).includes(normText(text))

/** Вклад фраз в точность слова text: { score 0…1, events } или null (слова ни в одной сыгранной фразе нет) */
export function phrasePart(list, text) {
  const events = (list ?? []).filter(e => hasWord(e, text))
  if (!events.length) return null
  return { score: events.reduce((a, e) => a + phraseEventScore(e), 0) / events.length, events }
}

/** Пометка фразы для слова в расшифровке точности: «во фразе Nice to meet you спутал» / «… не успел» / «… нечисто»; всё чисто — '' */
export function phraseNote(part) {
  const bad = part?.events?.find(e => !e.ok) ?? part?.events?.find(e => !e.clean)
  if (!bad) return ''
  return `во фразе ${bad.text} ${!bad.ok ? (bad.confusedWith ? 'спутал' : 'не успел') : 'нечисто'}`
}

/**
 * Фразы итога: [{ key, text, ru, r2: { ok, clean, ratio } | null, p2: { ok, clean, smooth, maxPause } | null, weak }] по порядку первого хода;
 * r2 — проход 1 «Скажи» (по словам), p2 — проход 2 «Скажи» (без остановок); weak — что-то не так (проход 1 или 2 не чисто, смысл не узнан)
 */
export function phraseSummary(list) {
  const by = new Map()
  for (const e of list ?? []) {
    const row = by.get(e.phraseKey) ?? { key: e.phraseKey, text: e.text, ru: e.ru, r2: null, p2: null }
    if (e.pass === 2) row.p2 = { ok: e.ok, clean: e.clean, smooth: !!e.smooth, maxPause: e.maxPause ?? null }
    else if (e.pass === 3) row.q = { ok: e.ok, clean: e.clean, ratio: e.ratio } // ход-вопрос «Репетиции заказа»
    else row.r2 = { ok: e.ok, clean: e.clean, ratio: e.ratio }
    by.set(e.phraseKey, row)
  }
  const bad = r => !!r && (!r.ok || !r.clean)
  return [...by.values()].map(r => ({ ...r, weak: bad(r.r2) || bad(r.p2) || bad(r.q) }))
}

/** Сколько ходов фраз верно / всего (строка «Фразы» итога) */
export const phraseCount = list => ({ ok: (list ?? []).filter(e => e.ok).length, total: (list ?? []).length })

/** Счёт слова text во фразах для памяти: { hit, miss, unclean } — по единицам racePhrasePasses.phraseUnits («Скажи» — фраза по двум проходам: again — промах, hard — зачёт и unclean) */
export function phraseHits(list, text) {
  const ev = phraseUnits(list).filter(e => hasWord(e, text))
  return { hit: ev.filter(e => e.ok).length, miss: ev.filter(e => !e.ok).length, unclean: ev.filter(e => e.ok && e.unclean).length }
}

/**
 * Слова фраз (из words фразы плана: с переводом), которых нет среди слов «Пинг-понга» (seen — ключи normText): [{ text, translation, score, tone, note }] — их тоже показывает итог.
 * phrases — фразы плана (racePhraseData.phrasesOf), list — события.
 */
export function phraseOnlyWords(phrases, list, seen = new Set()) {
  const out = []
  const played = new Set((list ?? []).map(e => e.phraseKey))
  for (const p of phrases ?? []) {
    if (!played.has(p.key)) continue
    for (const w of p.words ?? []) {
      const k = normText(w.text)
      if (!k || seen.has(k)) continue
      seen.add(k)
      const { miss } = phraseHits(list, w.text)
      const score = miss * PHRASE_WEAK
      out.push({ text: w.text, translation: w.translation ?? '', score, tone: weakTone(score), note: miss ? 'ошибка' : 'верно' })
    }
  }
  return out
}
