// Установка программы озвучки в папку, которую владелец выбрал прямо в браузере (Chrome / Edge, File System Access API): страница сама «распаковывает» туда файлы программы,
// помнит папку (IndexedDB) и потом читает из неё журналы (install.log — окно установки, launcher.log — пускатель) для отправки в GitHub, даже когда пускатель не отвечает.
// Запустить программу браузер не может — это единственное действие руками (двойной щелчок по install.bat в выбранной папке).
const DB = 'pithy-pc-folder', STORE = 'kv', KEY = 'tts'
export const LOG_FILES = ['install.log', 'launcher.log']

export const canPickFolder = (w = globalThis) => typeof w.showDirectoryPicker === 'function'

function idb(mode, fn) {
  return new Promise((resolve, reject) => {
    const open = indexedDB.open(DB, 1)
    open.onupgradeneeded = () => open.result.createObjectStore(STORE)
    open.onerror = () => reject(open.error)
    open.onsuccess = () => { try { const tx = open.result.transaction(STORE, mode); const rq = fn(tx.objectStore(STORE)); tx.oncomplete = () => { open.result.close(); resolve(rq.result) }; tx.onerror = () => reject(tx.error) } catch (e) { reject(e) } } // запись может бросить сразу (объект не сохраняется) — иначе обещание повисло бы
  })
}
const remember = dir => idb('readwrite', s => s.put(dir, KEY)).catch(() => {})
export const savedFolder = () => idb('readonly', s => s.get(KEY)).catch(() => null)

/** Выбрать (или создать в окне выбора) папку и записать туда файлы программы. onStep(записано, всего, имя файла). → { name: имя папки, count } */
export async function installToFolder(files, { pick = () => globalThis.showDirectoryPicker({ mode: 'readwrite', id: 'pithy-tts' }), onStep = () => {}, keep = remember } = {}) {
  let dir
  try { dir = await pick() } catch (e) { if (e?.name === 'AbortError') return null; throw new Error(`папку выбрать не удалось: ${e?.message ?? e}`) }
  const list = Object.entries(files)
  let i = 0
  for (const [name, text] of list) {
    onStep(i++, list.length, name)
    try { const w = await (await dir.getFileHandle(name, { create: true })).createWritable(); await w.write(text); await w.close() }
    catch (e) { throw new Error(`файл ${name} записать не удалось (${e?.message ?? e}) — выберите другую папку, не системную`) }
  }
  onStep(list.length, list.length, '')
  await keep(dir)
  return { name: dir.name, count: list.length }
}

/** Хвосты журналов из запомненной папки → [{ name, text }]; папки нет или доступ не дали — []. ask: true — можно спросить разрешение (вызов из нажатия кнопки) */
export async function readFolderLogs({ folder = savedFolder, ask = true, tail = 200 } = {}) {
  try {
    const dir = await folder()
    if (!dir) return []
    if ((await dir.queryPermission({ mode: 'read' })) !== 'granted' && !(ask && (await dir.requestPermission({ mode: 'read' })) === 'granted')) return []
    const out = []
    for (const name of LOG_FILES) {
      try { const text = await (await (await dir.getFileHandle(name)).getFile()).text(); out.push({ name, text: text.split('\n').slice(-tail).join('\n') }) } catch { /* такого журнала ещё нет */ }
    }
    return out
  } catch { return [] }
}
