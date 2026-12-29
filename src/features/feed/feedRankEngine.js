import { MIN_DIFFICULTY_VOTES } from '../../shared/api/difficultyApi.js'
import { rankModulesOrder } from '../../shared/lib/ranking/rankWeighted.js'
import { getLevel } from '../../shared/lib/level/levelFeed.js'
import { rankFeed, moduleWords, phraseInfo } from './feedKnowledge.js'

// Переключатель движка порядка ленты (PROJECT.md → «Движок сигналов ленты»):
//   engine 'legacy'   — ТОЧНО прежний rankFeed (feedKnowledge.js), конфиг не влияет;
//   engine 'weighted' — взвешенная сумма сигналов (shared/lib/ranking/rankWeighted.js).
// rank — { stepOf, lessonWord, skipped, seed } | null (память ещё грузится).
// Без памяти (rank null) оба пути отдают порядок админа — первая выдача ждёт
// память до RANK_WAIT_MS (useFeedModules), дальше круг держит latchRank.

// fit — уровень слушателя, если о нём есть данные (feedLevelFit.js; null — нет): legacy ставит по нему фразы внутри ступеней памяти, weighted
// считает сигнал level_fit с его весом из конфига, хотя в админке он ещё «собираем» (ctx.force).
export function buildRankCtx(rank, fit = null) {
  const lessonWord = rank?.lessonWord
  return {
    stepOf: rank?.stepOf,
    skipped: rank?.skipped ?? new Set(),
    seed: rank?.seed ?? 1,
    minDifficultyVotes: MIN_DIFFICULTY_VOTES,
    level: fit ?? getLevel(), // профиль уровня слушателя — для сигнала level_fit
    force: fit ? ['level_fit'] : [],
    analyze(m) {
      const words = moduleWords(m.lessonIds, lessonWord)
      return { words, info: rank?.stepOf ? phraseInfo(words, rank.stepOf) : { total: words.length, newWords: words, shaky: [] } }
    },
  }
}

export function rankFeedByConfig(modules, rank, config, fit = null) {
  if (config?.engine !== 'weighted') return rankFeed(modules, fit ? { ...(rank ?? {}), level: fit } : rank ?? undefined)
  if (!rank || modules.length < 2) return modules
  return rankModulesOrder(modules, buildRankCtx(rank, fit), config)
}
