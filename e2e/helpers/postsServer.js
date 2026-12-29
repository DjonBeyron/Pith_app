import { NEWBIE_HOST } from './newbieBackend.js'

// Сервер постов в памяти для сценариев e2e/newbie-posts.spec.js (поверх заглушки бэкенда newbieBackend.js): таблица feed_posts
// (чтение — как RLS: гость видит только опубликованные не-превью; запись и удаление), настройки приложения, библиотека озвучки
// (чтение и запись), функции «озвучить» и «дать адрес загрузки», сами файлы озвучки (короткий настоящий звук).
// missing: true — таблицы постов в базе нет (миграция не применена): PostgREST отвечает 404 с кодом PGRST205.
const HOST = new RegExp(`^https://${NEWBIE_HOST.replaceAll('.', '\\.')}/`)
const CORS = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' }
const json = (route, payload, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(payload), headers: CORS })

function wav(ms = 250) { // тон 330 Гц
  const rate = 8000, n = Math.floor(rate * ms / 1000), buf = Buffer.alloc(44 + n * 2)
  buf.write('RIFF', 0); buf.writeUInt32LE(36 + n * 2, 4); buf.write('WAVEfmt ', 8); buf.writeUInt32LE(16, 16); buf.writeUInt16LE(1, 20); buf.writeUInt16LE(1, 22)
  buf.writeUInt32LE(rate, 24); buf.writeUInt32LE(rate * 2, 28); buf.writeUInt16LE(2, 32); buf.writeUInt16LE(16, 34); buf.write('data', 36); buf.writeUInt32LE(n * 2, 40)
  for (let i = 0; i < n; i++) buf.writeInt16LE(Math.round(Math.sin(2 * Math.PI * 330 * i / rate) * 6000), 44 + i * 2)
  return buf
}
export const audioUrl = key => `https://${NEWBIE_HOST}/media/own-${encodeURIComponent(key)}.wav`
export const audioRows = keys => keys.map(key => ({ key, lang: 'en', text: key, url: audioUrl(key) }))

export async function postsServer(page, { posts = [], settings = {}, audio = [], admin = false, missing = false } = {}) {
  const store = { posts: [...posts], settings: { ...settings }, audio: audioRows(audio), tts: [], uploads: 0, played: [] }
  const sound = wav()
  await page.route(HOST, async route => {
    const req = route.request(), url = new URL(req.url()), method = req.method(), query = decodeURIComponent(url.search)
    if (method === 'OPTIONS') return route.fulfill({ status: 204, headers: CORS })
    if (url.pathname === '/rest/v1/feed_posts') {
      if (missing) return json(route, { code: 'PGRST205', details: null, hint: null, message: "Could not find the table 'public.feed_posts' in the schema cache" }, 404)
      if (method === 'GET') return json(route, store.posts.filter(p => admin || (p.published && !p.preview_only)).sort((a, b) => a.sort - b.sort))
      if (method === 'DELETE') { const id = /id=eq\.([\w-]+)/.exec(query)?.[1]; store.posts = store.posts.filter(p => p.id !== id); return json(route, []) }
      const row = JSON.parse(req.postData())
      const prev = store.posts.find(p => p.id === row.id)
      const next = { created_at: new Date().toISOString(), ...prev, ...row }
      store.posts = [...store.posts.filter(p => p.id !== row.id), next]
      return json(route, [next])
    }
    if (url.pathname === '/rest/v1/app_settings') {
      const key = /key=eq\.([a-z0-9_]+)/.exec(query)?.[1]
      if (method === 'GET') return key && store.settings[key] !== undefined ? json(route, [{ value: store.settings[key] }]) : route.fallback()
      const b = JSON.parse(req.postData()); store.settings[b.key] = b.value
      return json(route, [{ key: b.key }])
    }
    if (url.pathname === '/rest/v1/word_audio') {
      if (method === 'GET') return json(route, store.audio)
      const row = JSON.parse(req.postData()); store.audio = [...store.audio.filter(r => r.key !== row.key), row]
      return json(route, row)
    }
    if (url.pathname === '/functions/v1/tts-elevenlabs') { store.tts.push(JSON.parse(req.postData()).text); return json(route, { audioBase64: sound.toString('base64'), contentType: 'audio/wav', wordTimings: [] }) }
    if (url.pathname === '/functions/v1/r2-upload-url') { store.uploads++; return json(route, { uploadUrl: `https://${NEWBIE_HOST}/upload/${store.uploads}`, publicUrl: `https://${NEWBIE_HOST}/media/own-up${store.uploads}.wav` }) }
    if (url.pathname.startsWith('/upload/')) return route.fulfill({ status: 200, body: '', headers: CORS })
    if (url.pathname.startsWith('/media/own-')) { store.played.push(decodeURIComponent(url.pathname.slice('/media/own-'.length))); return route.fulfill({ status: 200, contentType: 'audio/wav', body: sound, headers: CORS }) }
    return route.fallback()
  })
  return store
}
