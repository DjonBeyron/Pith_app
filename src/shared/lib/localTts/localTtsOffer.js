// «Запустить озвучку на ПК?» — мост между generateSpeechLocal (любой редактор озвучивает через ПК, а сервер не запущен) и окном LocalTtsStartOffer.jsx (владелец 2026-12-07:
// «если запуска не было — предложить запустить»). Окно регистрирует себя (setOfferUi); озвучка зовёт offerStart() и ждёт: true — сервер поднят, запрос можно повторить.
// Пачка реплик ждёт одно и то же окно; отказ запоминается на DECLINE_MS, чтобы каждая следующая реплика пачки не спрашивала заново. Без окна (тесты, плеер) — сразу false.
export const DECLINE_MS = 60000

let ui = null, pending = null, declinedAt = -Infinity

/** Окно регистрирует показ: ask() → Promise<boolean>; возвращает отписку */
export function setOfferUi(ask) { ui = ask; return () => { if (ui === ask) ui = null } }

/** Предложить запуск: → true, если сервер поднят */
export function offerStart(now = Date.now()) {
  if (!ui || now - declinedAt < DECLINE_MS) return Promise.resolve(false)
  pending ??= Promise.resolve(ui()).then(ok => { pending = null; if (!ok) declinedAt = Date.now(); return !!ok }, () => { pending = null; return false })
  return pending
}

/** Для тестов: забыть отказ и окно */
export function resetOffer() { ui = null; pending = null; declinedAt = -Infinity }
