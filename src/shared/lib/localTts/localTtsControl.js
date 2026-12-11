// Управление озвучкой на ПК из вкладки «Озвучка ПК»: пускатель (tools/local-tts/launcher.py, порт 8764 — установить / запустить / перезапустить / остановить / журнал)
// и пресеты голосов на сервере (порт 8765 — список, создать из записи, придумать по описанию, удалить). Каждый запрос пишется в журнал (localTtsLog.js).
import { localTtsUrl } from '../localTtsApi.js'
import { ttsLog } from './localTtsLog.js'

export const LAUNCHER_URL = 'http://127.0.0.1:8764'
export const LAUNCHER_NEED = 12 // версия пускателя в текущем установщике (VERSION в tools/local-tts/launcher.py; сверяется тестом архива): на ПК старше — вкладка зовёт обновить
export const MAX_VOICE_FILE = 300 * 1024 * 1024 // запись целиком читается в память сервера — пятичасовой файл сначала обрежьте до чистого куска

export async function call(base, path, { method = 'GET', body = null, raw = null, timeout = 8000, quiet = false } = {}) {
  let res
  try {
    res = await fetch(`${base}${path}`, { method, ...(raw ? { body: raw } : body ? { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : {}), signal: AbortSignal.timeout(timeout) })
  } catch (e) { if (!quiet) ttsLog(`${method} ${path}: нет связи (${e?.name ?? ''} ${e?.message ?? e})`); const err = new Error('нет связи'); err.offline = true; throw err }
  const data = await res.json().catch(() => ({}))
  if (!res.ok) { ttsLog(`${method} ${path}: ответ ${res.status} ${data.error ?? data.detail ?? ''}`); throw new Error(data.error ?? data.detail ?? `ответ ${res.status}`) }
  if (!quiet) ttsLog(`${method} ${path}: ок`)
  return data
}

/** Состояние пускателя и сервера: { launcher, installed, gpu, server: 'off'|'starting'|'on'|'crashed', model, seconds, health, job } */
export const launcherStatus = () => call(LAUNCHER_URL, '/status', { timeout: 2500, quiet: true })
/** Команда пускателю: 'install' | 'start' | 'restart' | 'stop' */
export const launcherCmd = (cmd, model) => call(LAUNCHER_URL, `/${cmd}`, { method: 'POST', body: { model } })
export const launcherLog = (n = 200) => call(LAUNCHER_URL, `/log?n=${n}`, { quiet: true }).then(r => r.text ?? '')

/** → { voices: [{ code, title, seconds, text, source, created }], job } */
// eng — движок ('qwen' | 'moss'): у серверов одинаковые адреса пресетов, разные порты
export const listLocalVoices = (eng = 'qwen') => call(localTtsUrl(eng), '/voices', { quiet: true })
export const voiceSampleUrl = (code, eng = 'qwen') => `${localTtsUrl(eng)}/voices/${encodeURIComponent(code)}/audio`
export const deleteLocalVoice = (code, eng = 'qwen') => call(localTtsUrl(eng), `/voices/${encodeURIComponent(code)}`, { method: 'DELETE' })
/** Поправить название / текст образца пресета */
export const editLocalVoice = (code, patch, eng = 'qwen') => call(localTtsUrl(eng), `/voices/${encodeURIComponent(code)}`, { method: 'PUT', body: patch })
export const designLocalVoice = ({ title, instruct, count = 3 }) => call(localTtsUrl(), '/design', { method: 'POST', body: { title, instruct, count } })
/** Модель разбирает образец голоса сразу → { took } секунд; старый сервер этого не умеет — null (разберёт при первой реплике) */
export const warmLocalVoice = (code, eng = 'qwen') => call(localTtsUrl(eng), `/voices/${encodeURIComponent(code)}/warm`, { method: 'POST', timeout: 300000 }).catch(e => { if (/404|405/.test(e.message)) return null; throw e })
export const QUERY_TEXT_MAX = 300 // длинный текст образца в адресе запроса сервер отвергает (кириллица в адресе раздувается вшестеро) — остаток дописывается следом
/** Запись → пресет: кусок [start, start + seconds]; text пустой — сервер распознает сам. Длинный текст: в запросе его начало, целиком — правкой пресета сразу после создания */
export async function createLocalVoice(file, { title, text = '', start = 0, seconds = 18 }, eng = 'qwen') {
  if (file.size > MAX_VOICE_FILE) throw new Error('файл больше 300 МБ — вырежьте из записи чистый кусок на 20–60 секунд и загрузите его')
  const full = text.trim()
  const q = new URLSearchParams({ title, text: full.slice(0, QUERY_TEXT_MAX), start: String(start), seconds: String(seconds) })
  const info = await call(localTtsUrl(eng), `/voices?${q}`, { method: 'POST', raw: file, timeout: 600000 })
  if (full.length <= QUERY_TEXT_MAX) return info
  try { return await editLocalVoice(info.code, { text: full }, eng) } catch (e) { throw new Error(`голос «${info.title}» создан, но текст образца записался не целиком (${e.message}) — поправьте его у пресета в «Голосах»`) }
}

/** Почему страница не достучалась до ПК — подсказки для человека (и в лог) */
export async function diagnoseLocal(nav = globalThis.navigator, loc = globalThis.location) {
  const out = []
  const ua = nav?.userAgent ?? ''
  if (/iPhone|iPad|Android/i.test(ua)) out.push('это телефон или планшет: озвучка на ПК работает только в Chrome на самом компьютере')
  else if (!/Chrome\//.test(ua)) out.push('нужен Chrome (или Edge): Safari и Firefox не пускают сайт к программам на компьютере')
  for (const name of ['local-network-access', 'loopback-network']) {
    try { const p = await nav.permissions.query({ name }); if (p.state === 'denied') out.push('Chrome запретил этому сайту доступ к локальной сети: значок слева от адреса → «Настройки сайта» → «Доступ к локальной сети / приложениям на устройстве» → Разрешить'); if (p.state === 'prompt') out.push('Chrome ещё не спрашивал разрешение на доступ к локальной сети — нажмите «Проверить связь» и ответьте «Разрешить»') } catch { /* браузер не знает такого разрешения */ }
  }
  if (loc?.protocol === 'https:' && !out.length) out.push('пускатель не запущен: один раз запустите tools/local-tts/install.bat (дальше он включается вместе с Windows)')
  return [...new Set(out)]
}
