// Принудительная проверка обновления (кнопка в админке): сверяем /version.json с версией этой страницы.
// Применение — через общий механизм shellClient (сброс кеша оболочки + reload), здесь только чистая логика.

// Итог сверки: 'update' (на сервере другая версия), 'none' (та же), 'error' (не удалось узнать)
export function decideForced({ netVersion, appVersion }) {
  if (!netVersion) return 'error'
  return netVersion === appVersion ? 'none' : 'update'
}

// Спросить сервер: { state, netVersion }. fetchFn подменяется в тестах
export async function checkNetVersion(appVersion, fetchFn = fetch) {
  try {
    const res = await fetchFn(`/version.json?t=${Date.now()}`, { cache: 'no-store' })
    if (!res.ok) return { state: 'error', reason: `сервер ответил ${res.status}` }
    const netVersion = (await res.json()).v
    return { state: decideForced({ netVersion, appVersion }), netVersion }
  } catch {
    return { state: 'error', reason: 'нет сети' }
  }
}
