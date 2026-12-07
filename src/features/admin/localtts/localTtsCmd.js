import { launcherCmd } from '../../../shared/lib/localTts/localTtsControl.js'

// Кнопки блока «Сервер» → команда пускателю. Чистая часть вынесена ради теста: каждая команда обязана уйти на ПК (v3.3.458: из-за опечатки уходила только «установить»,
// «Запустить» молчала) и сразу дать отклик человеку.
export const CMD = { install: 'установить', start: 'запустить', restart: 'перезапустить', stop: 'остановить' }

export async function runCmd(name, model, { send = launcherCmd, onMsg = () => {}, refresh = () => {} } = {}) {
  onMsg(`Команда «${CMD[name]}» отправлена…`)
  try { await send(name, model); onMsg(''); refresh(); return true } catch (e) { onMsg(`Не получилось: ${e.message}`); return false }
}
