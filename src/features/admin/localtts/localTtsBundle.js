// Установщик озвучки на ПК одним архивом: файлы из tools/local-tts вшиты в приложение как текст и собираются в zip прямо в браузере (zipStore.js) — владельцу не нужен доступ к папке проекта.
// Модуль подгружается только по кнопке «Скачать установщик» (динамический import из LocalTtsDownload.jsx).
import installBat from '../../../../tools/local-tts/install.bat?raw'
import installPy from '../../../../tools/local-tts/install.py?raw'
import uninstallBat from '../../../../tools/local-tts/uninstall.bat?raw'
import launcher from '../../../../tools/local-tts/launcher.py?raw'
import launcherUpdate from '../../../../tools/local-tts/launcher_update.py?raw'
import server from '../../../../tools/local-tts/server.py?raw'
import engine from '../../../../tools/local-tts/engine.py?raw'
import presets from '../../../../tools/local-tts/presets.py?raw'
import align from '../../../../tools/local-tts/align.py?raw'
import polish from '../../../../tools/local-tts/polish.py?raw'
import requirements from '../../../../tools/local-tts/requirements.txt?raw'
import mossCtl from '../../../../tools/local-tts/moss_ctl.py?raw'
import mossInstall from '../../../../tools/local-tts/moss_install.py?raw'
import mossServer from '../../../../tools/local-tts/moss_server.py?raw'
import mossEngine from '../../../../tools/local-tts/moss_engine.py?raw'
import mossData from '../../../../tools/local-tts/moss_data.py?raw'
import mossTrain from '../../../../tools/local-tts/moss_train.py?raw'
import mossPatch from '../../../../tools/local-tts/moss_patch.py?raw'
import mossDesign from '../../../../tools/local-tts/moss_design.py?raw'
import diskProbe from '../../../../tools/local-tts/disk_probe.py?raw'
import mossPool from '../../../../tools/local-tts/moss_pool.py?raw'
import mossRequirements from '../../../../tools/local-tts/moss_requirements.txt?raw'
import readme from '../../../../tools/local-tts/README.md?raw'
import { zipStore } from '../../../shared/lib/zipStore.js'

export const BUNDLE_DIR = 'pithy-local-tts'
const crlf = t => t.replace(/\r?\n/g, '\r\n') // батники — с переводами строк Windows: с «\n» cmd может не найти метку goto
export const BUNDLE_FILES = { 'install.bat': crlf(installBat), 'install.py': installPy, 'uninstall.bat': crlf(uninstallBat), 'launcher.py': launcher, 'launcher_update.py': launcherUpdate, 'server.py': server, 'engine.py': engine, 'presets.py': presets, 'align.py': align, 'polish.py': polish, 'requirements.txt': requirements, 'README.md': readme,
  // MOSS-TTS, второй движок: часть пускателя (moss_ctl, moss_install), сервер и дообучение (запускаются из окружения в папке MOSS)
  'moss_ctl.py': mossCtl, 'moss_install.py': mossInstall, 'moss_server.py': mossServer, 'moss_engine.py': mossEngine, 'moss_data.py': mossData, 'moss_train.py': mossTrain, 'moss_patch.py': mossPatch, 'moss_design.py': mossDesign, 'moss_pool.py': mossPool, 'disk_probe.py': diskProbe, 'moss_requirements.txt': mossRequirements }
/** Версия пускателя в этом архиве (строка VERSION в launcher.py): вкладка сравнивает её с работающим на ПК и зовёт обновиться */
export const BUNDLE_LAUNCHER = Number(/PORT, SERVER_PORT, VERSION = \d+, \d+, (\d+)/.exec(launcher)?.[1] ?? 0)

export function bundleZip() { return zipStore(Object.entries(BUNDLE_FILES).map(([name, text]) => ({ name: `${BUNDLE_DIR}/${name}`, text }))) }
export function downloadBundle() {
  const url = URL.createObjectURL(new Blob([bundleZip()], { type: 'application/zip' }))
  const a = document.createElement('a'); a.href = url; a.download = `${BUNDLE_DIR}.zip`; document.body.append(a); a.click(); a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 10000)
}
