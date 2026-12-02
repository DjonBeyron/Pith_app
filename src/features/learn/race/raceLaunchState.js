// Что показывает вход в игру «Встряхнём память» в «Моей памяти» (RaceLaunch.jsx) по готовности плана (pitrace/plan/racePlanReady.planReadiness). Чистая функция.
//  → { kind: 'play' (есть слова «пора» — «Сыграть», count — сколько закроет игра) | 'more' (всё повторено — «Ещё игра») | 'need' (мало слов — «нужно ещё N», need) | 'none' (ничего) }
// Админ видит кнопку и при нехватке слов: режим теста в слое запуска обходит порог. Данные не загрузились — ничего и админу.
export const PLAY_MAX = 10 // игра закрывает до десяти слов «пора» (raceWords.SPRINT_MAX)

export function launchState(ready, isAdmin = false) {
  if (!ready || ready.reason === 'offline' || ready.reason === 'vacation') return { kind: 'none' }
  if (ready.ok || isAdmin) return ready.due > 0 ? { kind: 'play', count: Math.min(ready.due, PLAY_MAX) } : { kind: 'more' }
  return ready.reason === 'few' ? { kind: 'need', need: ready.need } : { kind: 'none' }
}
