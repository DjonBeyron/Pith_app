// MOSS-TTS (второй движок озвучки на ПК, владелец 2026-12-11): команды пускателю (tools/local-tts/moss_ctl.py — папка, установка, запуск, дообучение, удаление модели)
// и наборы фраз для дообучения на сервере MOSS (порт 8766, moss_data.py). Пресеты голосов и /tts у MOSS те же, что у Квина, — ими занимается localTtsControl.js с eng = 'moss'.
import { localTtsUrl, localTtsCfg, setLocalTtsCfg } from '../localTtsApi.js'
import { call, LAUNCHER_URL, editLocalVoice } from './localTtsControl.js'

const url = () => localTtsUrl('moss')
export const MAX_SET_FILE = 2 * 1024 * 1024 * 1024 // длинная запись читается в память сервера целиком

/** Команда пускателю про MOSS: 'home' | 'install' ({ home }) · 'start' | 'restart' ({ model }) · 'stop' · 'train' ({ dataset, name, epochs, lr, depth, ref }) · 'install-stop' · 'train-stop' · 'model-delete' ({ path }) */
export const mossCmd = (cmd, body = {}) => call(LAUNCHER_URL, `/moss/${cmd}`, { method: 'POST', body })

/** «Придумать голос» без записи: { title, instruct, sample, count, temperature, top_p, top_k, pitch: 'high'|'low'|'any' } → ход в voices.job (GET /voices) */
export const designMossVoice = body => call(url(), '/design', { method: 'POST', body })

/** Сделать голос code голосом Пита / Мии: выбор хранится на ПК (voices/roles.json) с копией образца — не теряется при смене браузера или адреса сайта */
export const setMossRole = (who, code) => editLocalVoice(code, { role: who }, 'moss')
/** Сверка «кто какой голос»: записано на ПК — браузер берёт оттуда; на ПК пусто, а в браузере выбран существующий голос — дописываем на ПК (выбор, сделанный до v3.3.537).
 * roles — ответ сервера (undefined у старого сервера), voices — пресеты. → что изменилось в браузере ({} — ничего) */
export function syncMossRoles(roles, voices, push = setMossRole) {
  if (!roles) return {}
  const cfg = localTtsCfg('moss'), has = c => voices.some(v => v.code === c), patch = {}
  for (const who of ['pit', 'mia']) {
    if (has(roles[who])) { if (cfg[who] !== roles[who]) patch[who] = roles[who] } else if (has(cfg[who])) Promise.resolve(push(who, cfg[who])).catch(() => {})
  }
  if (Object.keys(patch).length) setLocalTtsCfg(patch, 'moss')
  return patch
}

/** → { sets: [{ name, clips, all, seconds }], cut: ход разбора записи } */
export const listSets = () => call(url(), '/datasets', { quiet: true })
/** → { name, clips: [{ id, file, seconds, text, skip, src }] } */
export const getSet = name => call(url(), `/datasets/${encodeURIComponent(name)}`, { quiet: true })
export const clipUrl = (name, id) => `${url()}/datasets/${encodeURIComponent(name)}/${id}/audio`
export const editClip = (name, id, patch) => call(url(), `/datasets/${encodeURIComponent(name)}/${id}`, { method: 'PUT', body: patch })
/** Удалить фразы пачкой: { src } — все из одного загруженного файла, { skipped: true } — все отмеченные «не брать», { latin: true } — все с латинскими буквами (английские слова) → сводка набора + gone (сколько удалено) */
export const dropClips = (name, body) => call(url(), `/datasets/${encodeURIComponent(name)}/drop`, { method: 'POST', body })
/** Удалить набор целиком — через пускатель: работает и когда сервер MOSS выключен (после обучения) */
export const deleteSet = name => mossCmd('set-delete', { name })
/** Длинная запись → фразы с текстом в набор name (дописываются); lang: '' — язык определится сам, 'ru' | 'en' */
export function addRecording(file, { name, lang = '' }) {
  if (file.size > MAX_SET_FILE) throw new Error('файл больше 2 ГБ — разделите запись на части и загрузите по очереди в один набор')
  const q = new URLSearchParams({ name, src: file.name.slice(0, 80), lang })
  return call(url(), `/datasets?${q}`, { method: 'POST', raw: file, timeout: 3 * 3600 * 1000 })
}

/** Имя набора / модели для папки на диске: латиница, цифры, дефис */
export const slug = s => String(s ?? '').toLowerCase().replace(/[^a-z0-9_-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40)
/** Сколько это по времени: 754 → «12 мин 34 с» */
export const mins = sec => (sec >= 60 ? `${Math.floor(sec / 60)} мин ${Math.round(sec % 60)} с` : `${Math.round(sec)} с`)
/** Оценка набора для дообучения → { ok, text }: меньше 20 фраз обучение не начнётся; от 10 минут — имеет смысл; от 30 — хорошо */
export function setVerdict(set) {
  if (!set || set.clips < 20) return { ok: false, text: `мало: ${set?.clips ?? 0} фраз (нужно хотя бы 20, лучше от 100)` }
  if (set.seconds < 600) return { ok: true, text: `${set.clips} фраз, ${mins(set.seconds)} — для пробы хватит, для хорошего результата добавьте до 10–30 минут` }
  return { ok: true, text: `${set.clips} фраз, ${mins(set.seconds)} — ${set.seconds >= 1800 ? 'хороший объём' : 'достаточно'}` }
}
