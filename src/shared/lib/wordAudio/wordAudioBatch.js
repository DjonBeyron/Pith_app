import { dbg } from '../debug.js'

// Массовая озвучка слов — чистая логика (без React и сети: generate/onStep приходят снаружи).
// items — [{ key, text }]. force=false — «Озвучить недостающее»: готовое (есть в lib) не трогаем.
// force=true — «Переозвучить всё»: озвучиваем ВСЕ слова заново; прежний файл стирает saveWordAudio
// (только ПОСЛЕ записи новой строки в базу и только если url сменился), поэтому здесь удаления нет.
export function wordsToVoice(items, lib, force = false) {
  return force ? [...items] : items.filter(it => !lib?.get(it.key))
}

// Идёт по очереди; сбой одного слова не останавливает остальные. isCancelled() проверяется перед каждым словом.
// → { made, failed: { key: текст ошибки } }
export async function runWordBatch(items, { generate, onStep = () => {}, isCancelled = () => false }) {
  const failed = {}
  let made = 0
  for (let i = 0; i < items.length; i += 1) {
    if (isCancelled()) break
    const { key, text } = items[i]
    onStep(key, i, items.length)
    try { await generate(key, text); made += 1 } catch (e) {
      dbg('[word tts]', key, e?.message)
      failed[key] = e?.message || String(e)
    }
  }
  return { made, failed }
}
