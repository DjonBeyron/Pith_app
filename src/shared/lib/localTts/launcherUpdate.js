// Обновление программы озвучки на ПК прямо из вкладки (владелец 2026-12-11: «чтобы само скачивалось, распаковывалось и запускалось из браузера»): свежие файлы программы вшиты в приложение —
// вкладка шлёт их пускателю (POST /update, tools/local-tts/launcher_update.py), тот проверяет новую версию, заменяет свои файлы и перезапускается; вкладка ждёт, пока ответит новая версия.
// Умеет пускатель с версии UPDATE_FROM; более старому один раз нужен архив и install.bat. Шаги честные: onStep(сделано, всего, что сейчас).
import { call, LAUNCHER_URL, launcherStatus } from './localTtsControl.js'

export const UPDATE_FROM = 13
export const UPDATE_STEPS = 3
const pause = ms => new Promise(r => setTimeout(r, ms))

export async function updateLauncher({ load, send = files => call(LAUNCHER_URL, '/update', { method: 'POST', body: { files }, timeout: 120000 }), status = launcherStatus, onStep = () => {}, wait = pause, tries = 90 } = {}) {
  onStep(0, UPDATE_STEPS, 'собираю файлы новой версии')
  const { files, version } = await load()
  onStep(1, UPDATE_STEPS, `отправляю на компьютер ${Object.keys(files).length} файлов — программа проверяет новую версию`)
  await send(files)
  onStep(2, UPDATE_STEPS, 'программа на компьютере перезапускается')
  for (let i = 0; i < tries; i++) {
    await wait(700)
    const st = await status().catch(() => null)
    if (st?.launcher === version) { onStep(UPDATE_STEPS, UPDATE_STEPS, 'готово'); return st }
  }
  throw new Error('программа не ответила после перезапуска — запустите install.bat в её папке и пришлите лог')
}
