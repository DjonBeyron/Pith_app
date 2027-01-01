// Самая верхняя строка вкладки «Запуск»: один итог про оба раздела. Чистая функция от результата buildLaunchStats.
// → { tone: 'ok' | 'bad' | 'wait', text, parts: [{ id, text, tone }] }
export function launchVerdict({ rows, summary }) {
  const intro = rows.find(r => r.id === 'intro')
  const game = !intro || intro.status === 'nodata' ? { id: 'game', text: 'Первая игра: проверяю…', tone: 'wait' }
    : intro.ok ? { id: 'game', text: intro.soft ? 'Первая игра: готова, стоит дополнить до 15 слов' : 'Первая игра: готова', tone: intro.soft ? 'warn' : 'ok' } : { id: 'game', text: 'Первая игра: не готова', tone: 'bad' }
  const all = summary.passed === summary.total && summary.total > 0
  const content = { id: 'content', text: `Наполнение: ${summary.passed} из ${summary.total}`, tone: all ? 'ok' : 'bad' }
  const wait = summary.unknown > 0
  const tone = summary.ready ? 'ok' : wait && all ? 'wait' : 'bad'
  const text = summary.ready ? '✓ Приложение готово к запуску' : tone === 'wait' ? 'Проверяю готовность…' : 'К запуску пока не готово'
  return { tone, text, parts: [game, content] }
}
