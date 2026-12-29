import { MIN_DIFFICULTY_VOTES, effectiveDifficulty } from '../../shared/lib/level/effectiveDifficulty.js'

// Подсказка рядом с чипом «Сложность» (AdminDifficultyChip.jsx): сколько голосов и что важнее — голоса или выбор админа
const NAMES = { 1: 'лёгкая', 2: 'средняя', 3: 'сложная' }

export function difficultyHint(votes, median, admin) {
  if (votes >= MIN_DIFFICULTY_VOTES) {
    return `голоса: ${votes}, медиана ${median ?? '—'} (${NAMES[median] ?? 'нет'}) — голоса важнее выбора админа${admin ? `, он сейчас ${admin}` : ''}`
  }
  if (votes > 0) return `голосов ${votes} из ${MIN_DIFFICULTY_VOTES}: пока действует выбор админа`
  return 'голосов нет: действует выбор админа'
}

// Сложность фразы неизвестна: админ не назначил, а голосов ещё мало. Лента по уровню (после знакомства) считает такую
// фразу лёгкой — слабый и сильный ученик увидят её одинаково, поэтому админке нужен заметный сигнал. row — строка curricula.
export function difficultyMissing(row) {
  if (!row || row.is_pro) return false
  return effectiveDifficulty({ difficulty: row.difficulty, difficultyVotes: row.difficulty_votes, difficultyAdmin: row.difficulty_admin }) == null
}

// Сводка для списка модулей: сколько фраз без сложности и сколько из них уже видят ученики (опубликованы, не превью)
export function difficultyMissingSummary(rows) {
  const missing = (rows ?? []).filter(difficultyMissing)
  const live = missing.filter(r => r.published && !r.preview_only).length
  if (!missing.length) return null
  return `⚠ Сложность не назначена у ${missing.length} фраз${live ? ` (из них в ленте: ${live})` : ''} — лента по уровню считает их лёгкими. Нажми на значок «Сложность» в строке фразы.`
}
