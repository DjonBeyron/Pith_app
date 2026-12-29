// Что показывает строка игры «Встряхни память» в шапке «Моей памяти» (RaceLaunch.jsx) по готовности плана (pitrace/plan/racePlanReady.planReadiness). Чистая функция.
//  → { kind: 'play' (игра собирается — вторая строка под главной кнопкой; своего числа у неё нет: число «пора повторить» одно, на кнопке «Повторить» — решение владельца 2026-12-28)
//             | 'need' (годных слов меньше шести — «игра откроется через N слов», need) | 'none' (ничего), unvoiced }
// unvoiced — сколько слов не идут в игру только из-за озвучки перевода: ученику в строке 'need' — нейтральная приписка, админу — число.
// Админ видит строку игры и при нехватке слов: режим теста в слое запуска обходит порог. Данные не загрузились — ничего и админу.
export function launchState(ready, isAdmin = false) {
  if (!ready || ready.reason === 'offline' || ready.reason === 'vacation') return { kind: 'none' }
  const unvoiced = Math.max(0, ready.unvoiced ?? 0)
  if (ready.ok || isAdmin) return { kind: 'play', unvoiced, short: !ready.ok }
  return ready.reason === 'few' ? { kind: 'need', need: ready.need, unvoiced } : { kind: 'none' }
}
