// Тестовое ускорение: разбор ответа (judgeTurn) — чистая функция от хода и текста, а обход спрашивает одно и то же тысячи раз (перестановки слов «почти» и «мимо» дорогие)
export function memoJudge(real) {
  const seen = new WeakMap()
  return {
    ...real,
    judgeTurn(turn, heard) {
      let byText = seen.get(turn)
      if (!byText) seen.set(turn, byText = new Map())
      if (!byText.has(heard)) byText.set(heard, real.judgeTurn(turn, heard))
      return byText.get(heard)
    },
  }
}
