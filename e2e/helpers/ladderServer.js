import { expect } from '@playwright/test'
import { NEWBIE_HOST } from './newbieBackend.js'

// Общее для сценариев вкладки Админ → «Запуск» (newbie-ladder-own, newbie-launch-tab): сервер в памяти для слов первой игры
// (настройки, библиотека озвучки, функции «озвучить» и «дать адрес загрузки») и мелкие действия на странице.
const SHOTS = process.env.SHOTS
const HOST = new RegExp(`^https://${NEWBIE_HOST.replaceAll('.', '\\.')}/`)
const CORS = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' }
export const json = (route, payload) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(payload), headers: CORS })
export const ruKey = t => `ru:${t}`

// Сервер в памяти: настройки приложения, библиотека озвучки (чтение и запись), функции «озвучить» и «дать адрес загрузки»
export async function server(page, { settings = {}, audio = [], slow = 0 } = {}) {
  const store = { settings, audio: audio.map(key => ({ key, lang: 'en', url: `https://${NEWBIE_HOST}/media/own-${encodeURIComponent(key)}.mp3` })), tts: [], uploads: 0 }
  await page.route(HOST, async route => {
    const req = route.request(), url = new URL(req.url()), method = req.method()
    if (method === 'OPTIONS') return route.fulfill({ status: 204, headers: CORS })
    if (url.pathname === '/rest/v1/app_settings') {
      const key = /key=eq\.([a-z0-9_]+)/.exec(decodeURIComponent(url.search))?.[1]
      if (method === 'GET') return json(route, key && store.settings[key] !== undefined ? [{ value: store.settings[key] }] : [])
      const b = JSON.parse(req.postData()); store.settings[b.key] = b.value
      return json(route, [{ key: b.key }])
    }
    if (url.pathname === '/rest/v1/word_audio') {
      if (method === 'GET') return json(route, store.audio)
      const row = JSON.parse(req.postData()); store.audio = [...store.audio.filter(r => r.key !== row.key), row]
      return json(route, row) // upsert(...).select().single() — одна строка
    }
    if (url.pathname === '/functions/v1/tts-elevenlabs') { if (slow) await new Promise(r => setTimeout(r, slow)); store.tts.push(JSON.parse(req.postData()).text); return json(route, { audioBase64: 'AAAA', contentType: 'audio/mpeg', wordTimings: [] }) }
    if (url.pathname === '/functions/v1/r2-upload-url') { store.uploads++; return json(route, { uploadUrl: `https://${NEWBIE_HOST}/upload/${store.uploads}`, publicUrl: `https://${NEWBIE_HOST}/media/own-${store.uploads}.mp3` }) }
    if (url.pathname.startsWith('/upload/')) return route.fulfill({ status: 200, body: '', headers: CORS })
    if (url.pathname.startsWith('/media/own-')) return route.fulfill({ status: 200, contentType: 'audio/mpeg', body: '', headers: CORS })
    return route.fallback()
  })
  return store
}
export const rowWords = page => page.getByTestId('ladder-row').evaluateAll(els => els.map(e => e.dataset.word))
export const noScroll = async page => expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0)
export const change = (page, w) => page.getByRole('button', { name: `Изменить ${w}` }).click() // раскрыть строку слова (✎)
export const row = (page, w) => page.locator(`[data-testid="ladder-row"][data-word="${w}"]`)
// снимок всей карточки: на время снимка страница растягивается по содержимому (оболочка приложения держит высоту экрана)
export async function shot(page, name, { full = true } = {}) {
  if (!SHOTS) return
  if (!full) return void await page.screenshot({ path: `${SHOTS}/${name}.png` }) // только видимая часть (окно поверх страницы)
  const tag = await page.addStyleTag({ content: 'html, body, #root { height: auto !important; overflow: visible !important; }' })
  await page.screenshot({ path: `${SHOTS}/${name}.png`, fullPage: true })
  await tag.evaluate(el => el.remove())
}
/** Раскрыть «Слова ▾» / «Ещё действия ▾», если свёрнуто */
export async function openWords(page) { const b = page.getByTestId('ladder-words'); if ((await b.getAttribute('aria-expanded')) !== 'true') await b.click() }
export async function openMore(page) { const b = page.getByTestId('ladder-more'); if ((await b.getAttribute('aria-expanded')) !== 'true') await b.click() }
