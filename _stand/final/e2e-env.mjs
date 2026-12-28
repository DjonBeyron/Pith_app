// Окружение сквозного прогона (e2e-run.mjs): свой vite с подставным адресом Supabase, перехват сети (начисления, озвучка — гудки нужной длины), счётчики живых таймеров, звуков и микрофона.
import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'
import path from 'node:path'

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
const require = createRequire(path.join(ROOT, 'package.json'))
export const { chromium } = require('playwright-core')
const CHROME = process.env.CHROME || '/opt/pw-browsers/chromium-1243/chrome-linux64/chrome'

export async function startServer() {
  process.env.VITE_SUPABASE_URL = 'https://stand.supabase.co'
  process.env.VITE_SUPABASE_ANON_KEY = 'stand'
  const { createServer } = await import(require.resolve('vite'))
  const server = await createServer({ root: ROOT, logLevel: 'error', server: { port: 5287, strictPort: false, hmr: false } })
  await server.listen()
  const { port } = server.httpServer.address()
  return { server, url: `http://localhost:${port}/_stand/final/e2e.html` }
}

export const launch = () => chromium.launch({ executablePath: CHROME, args: ['--autoplay-policy=no-user-gesture-required', '--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'] })

function wav(seconds = 0.45, rate = 8000) {
  const n = Math.round(seconds * rate), b = Buffer.alloc(44 + n * 2)
  b.write('RIFF', 0); b.writeUInt32LE(36 + n * 2, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22)
  b.writeUInt32LE(rate, 24); b.writeUInt32LE(rate * 2, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(n * 2, 40)
  for (let i = 0; i < n; i++) b.writeInt16LE(Math.round(Math.sin(i * 2 * Math.PI * 440 / rate) * 3000), 44 + i * 2)
  return b
}

const PROFILE = { xp: 100, energy: 5, tickets: 0, is_admin: false, current_streak: 1, longest_streak: 1, cosmetics: {} }
const ANSWERS = { complete_lesson: 20, bump_streak_on_lesson: { incremented: false, streak: 1 }, award_module_ticket: { ok: true, tickets: 1, clean: true }, dialog_visit_done: { ok: true, xp: 10 }, save_lesson_stars: 3 }
export const AWARDS = Object.keys(ANSWERS)

/** net.fail / net.hang — имя RPC → сколько первых запросов оборвать / оставить без ответа */
export async function mockNet(context, net) {
  const beep = wav()
  await context.route('https://pub-stand.r2.dev/**', r => r.fulfill({ body: beep, contentType: 'audio/wav', headers: { 'access-control-allow-origin': '*' } }))
  await context.route('https://stand.supabase.co/**', async route => {
    const req = route.request(), u = new URL(req.url())
    const headers = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' }
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers })
    const rpc = u.pathname.match(/\/rpc\/(\w+)/)?.[1]
    if (rpc) {
      let args = null
      try { args = req.postDataJSON() } catch { /* без тела */ }
      net.calls.push({ rpc, args })
      if (net.fail[rpc] > 0) { net.fail[rpc]--; return route.abort('internetdisconnected') }
      if (net.hang[rpc] > 0) { net.hang[rpc]--; return undefined }
      return route.fulfill({ status: 200, headers, contentType: 'application/json', body: JSON.stringify(ANSWERS[rpc] ?? null) })
    }
    const one = String(req.headers().accept ?? '').includes('pgrst.object')
    const body = u.pathname.includes('/user_profiles') ? (one ? PROFILE : [PROFILE]) : one ? null : []
    return route.fulfill({ status: 200, headers, contentType: 'application/json', body: JSON.stringify(body) })
  })
}

/** Ставится до скриптов страницы: кто остался жить после выхода из финала */
export function probes({ user, micDenied }) {
  if (user) localStorage.setItem('sb-stand-auth-token', JSON.stringify({ access_token: `e30.${btoa(JSON.stringify({ sub: 'u1', exp: 4000000000 }))}.x`, refresh_token: 'r', token_type: 'bearer', expires_in: 3600, expires_at: 4000000000, user: { id: 'u1', aud: 'authenticated', email: 'stand@example.invalid' } }))
  const live = window.__live = { intervals: new Map(), media: new Set(), sources: new Set(), tracks: new Set() }
  const si = window.setInterval.bind(window), ci = window.clearInterval.bind(window)
  window.setInterval = (fn, ms, ...a) => { const id = si(fn, ms, ...a); live.intervals.set(id, `${ms} мс ${new Error().stack.split('\n')[2]?.trim()}`); return id }
  window.clearInterval = id => { live.intervals.delete(id); ci(id) }
  const play = HTMLMediaElement.prototype.play
  HTMLMediaElement.prototype.play = function (...a) { live.media.add(this); return play.apply(this, a) }
  const start = AudioBufferSourceNode.prototype.start
  AudioBufferSourceNode.prototype.start = function (...a) { if (this.loop) live.sources.add(this); return start.apply(this, a) }
  const stop = AudioBufferSourceNode.prototype.stop
  AudioBufferSourceNode.prototype.stop = function (...a) { live.sources.delete(this); return stop.apply(this, a) }
  const md = navigator.mediaDevices
  if (md?.getUserMedia) {
    const gum = md.getUserMedia.bind(md)
    md.getUserMedia = async c => {
      if (micDenied) throw new DOMException('denied', 'NotAllowedError')
      const s = await gum(c)
      s.getTracks().forEach(t => live.tracks.add(t))
      return s
    }
  }
}
