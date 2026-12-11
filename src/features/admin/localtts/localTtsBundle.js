// Установщик озвучки на ПК одним архивом: файлы из tools/local-tts вшиты в приложение как текст и собираются в zip прямо в браузере (zipStore.js) — владельцу не нужен доступ к папке проекта.
// Модуль подгружается только по кнопке «Скачать установщик» (динамический import из LocalTtsDownload.jsx).
import installBat from '../../../../tools/local-tts/install.bat?raw'
import installPy from '../../../../tools/local-tts/install.py?raw'
import uninstallBat from '../../../../tools/local-tts/uninstall.bat?raw'
import launcher from '../../../../tools/local-tts/launcher.py?raw'
import server from '../../../../tools/local-tts/server.py?raw'
import engine from '../../../../tools/local-tts/engine.py?raw'
import presets from '../../../../tools/local-tts/presets.py?raw'
import align from '../../../../tools/local-tts/align.py?raw'
import polish from '../../../../tools/local-tts/polish.py?raw'
import requirements from '../../../../tools/local-tts/requirements.txt?raw'
import readme from '../../../../tools/local-tts/README.md?raw'
import { zipStore } from '../../../shared/lib/zipStore.js'

export const BUNDLE_DIR = 'pithy-local-tts'
export const BUNDLE_FILES = { 'install.bat': installBat, 'install.py': installPy, 'uninstall.bat': uninstallBat, 'launcher.py': launcher, 'server.py': server, 'engine.py': engine, 'presets.py': presets, 'align.py': align, 'polish.py': polish, 'requirements.txt': requirements, 'README.md': readme }
/** Версия пускателя в этом архиве (строка VERSION в launcher.py): вкладка сравнивает её с работающим на ПК и зовёт обновиться */
export const BUNDLE_LAUNCHER = Number(/PORT, SERVER_PORT, VERSION = \d+, \d+, (\d+)/.exec(launcher)?.[1] ?? 0)

export function bundleZip() { return zipStore(Object.entries(BUNDLE_FILES).map(([name, text]) => ({ name: `${BUNDLE_DIR}/${name}`, text }))) }
export function downloadBundle() {
  const url = URL.createObjectURL(new Blob([bundleZip()], { type: 'application/zip' }))
  const a = document.createElement('a'); a.href = url; a.download = `${BUNDLE_DIR}.zip`; document.body.append(a); a.click(); a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 10000)
}
