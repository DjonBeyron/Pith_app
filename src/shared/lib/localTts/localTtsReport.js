// Отчёт «лог озвучки на ПК» для GitHub (ветка logs, по слову «читай»): состояние пускателя и сервера, причины «нет связи», журнал запросов страницы и хвост журнала с ПК (установка, запуск, ошибки модели).
import { uploadLogs, commentFile } from '../logUpload.js'
import { APP_VERSION } from '../version.js'
import { localTtsCfg, ttsProvider, localEngine } from '../localTtsApi.js'
import { launcherStatus, launcherLog, diagnoseLocal } from './localTtsControl.js'
import { ttsLogLines } from './localTtsLog.js'
import { readFolderLogs } from './pcFolder.js'

export async function buildLocalTtsReport({ status = launcherStatus, log = launcherLog, diagnose = diagnoseLocal, folderLogs = readFolderLogs, at = new Date() } = {}) {
  const st = await status().catch(e => ({ error: e.message }))
  const all = st.error ? '' : await log(4000).catch(() => '')
  const rows = all.split('\n') // журнал установки (pip) многословен и вытесняет главное — строки сервера и пускателя идут отдельно
  const main = rows.filter(l => !l.includes('установка]')).slice(-250).join('\n')
  const setup = rows.filter(l => l.includes('установка]')).slice(-60).join('\n')
  const fromFolder = await folderLogs().catch(() => []) // журналы прямо из папки программы (выбрана при установке из вкладки): есть, даже когда пускатель не отвечает
  const why = st.error ? await diagnose().catch(() => []) : []
  const text = [
    `Pithy — лог озвучки на ПК, v${APP_VERSION}, ${at.toISOString()}`,
    `Браузер: ${globalThis.navigator?.userAgent ?? '—'}`, `Страница: ${globalThis.location?.origin ?? '—'}`,
    `Чем озвучивать: ${ttsProvider()}, движок на ПК: ${localEngine()}; настройки Квина: ${JSON.stringify(localTtsCfg())}; настройки MOSS: ${JSON.stringify(localTtsCfg('moss'))}`,
    `Пускатель: ${st.error ? `НЕТ СВЯЗИ (${st.error})` : JSON.stringify(st)}`,
    ...(why.length ? ['Возможные причины:', ...why.map(w => `- ${w}`)] : []),
    '', '== Запросы страницы ==', ...ttsLogLines(), '', '== Журнал на ПК: сервер и пускатель ==', main || '(недоступен)', '', '== Журнал на ПК: установка (хвост) ==', setup || '(пусто)',
    ...fromFolder.flatMap(f => ['', `== Из папки программы: ${f.name} (хвост) ==`, f.text]),
  ].join('\n')
  return { name: `pithy-localtts-${at.toISOString().slice(0, 19).replace(/[:T]/g, '-')}.txt`, text }
}

/** Для SendLogButton: комментарий владельца + отчёт → строка-результат */
export async function sendLocalTtsLog(comment = '', opts = {}) {
  const files = [commentFile(comment), await buildLocalTtsReport()].filter(Boolean)
  return uploadLogs(files, opts)
}
