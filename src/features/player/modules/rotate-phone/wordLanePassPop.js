// Ответ «не знаю» в игре-знакомстве: что происходит с пилюлями на экране (движок пилюль зовёт это на событие fail с rep.pass).
// Голосом: лопается пилюля слова. Пальцами: лопаются все три варианта — первой та, по которой тапнули («не знаю», с залпом),
// остальные две следом через POP_NEXT_MS без залпа (одного залпа хватает, чтобы читалось «лопнуло», а узлов втрое меньше).
// Пилюля, которую лопнуть не вышло (уже улетает / не на экране), уходит как раньше: гаснет и возвращается в пул сама.
// Мягкий звук — тот же короткий «тик» появления плашки этапа (wordLanePlateSound.playPlate: 130 мс, вдвое тише ноты награды) — нового файла нет.
import { levelHex } from '../../../../shared/lib/memory/memoryLevels.js'
import { popBurst, calmPop } from './wordLanePop.js'
import { playPlate } from './wordLanePlateSound.js'

export const POP_NEXT_MS = 70

/**
 * e — событие fail (e.pills — пилюли слова); pool — пул пилюль; held — id пилюли → номер в пуле; gone — счётчик «пилюля слова ушла»;
 * decoys — чужие пилюли тройки ({ k, lane, tapped, end }), список чистится на месте. deps — подмены для тестов.
 */
export function passPop({ e, pool, held, gone, decoys = [] }, { burst = popBurst, calm = calmPop(), sound = playPlate } = {}) {
  const tapped = decoys.find(d => d.tapped)
  const word = e.pills.map(p => ({ p, k: held.get(p.id) })).filter(x => x.k != null)
  const main = tapped ? { k: tapped.k, lane: tapped.lane } : word[0] ? { k: word[0].k, lane: word[0].p.lane } : null
  const rect = main && !calm ? pool.el(main.k)?.getBoundingClientRect?.() ?? null : null // одно чтение рамки — до записей
  for (const { p, k } of word) {
    const a = pool.pop(k, { simple: calm, delay: tapped ? POP_NEXT_MS : 0 })
    if (a) { held.delete(p.id); gone.lingered(p.id, e.rep.idx, a) }
    p.gone = true
  }
  for (const d of decoys) { if (pool.pop(d.k, { simple: calm, delay: d === tapped ? 0 : POP_NEXT_MS })) d.popped = true; else d.end = 0 }
  for (let j = decoys.length - 1; j >= 0; j--) if (decoys[j].popped) decoys.splice(j, 1) // лопнувшая вернётся в пул сама, по концу анимации
  if (rect) burst(rect, levelHex((main.lane ?? 0) + 1))
  try { sound?.() } catch { /* звук необязателен */ }
  return { main: main?.k ?? null, burst: !!rect }
}
