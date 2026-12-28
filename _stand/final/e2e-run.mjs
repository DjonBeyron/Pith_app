// Сквозной прогон финала-диалога в браузере (375×812): node _stand/final/e2e-run.mjs [номера или часть названия] — таблица «сценарий → ок / что сломалось»,
// снимки падений — в E2E_SHOTS (или /tmp/final-e2e). Свой vite поднимается и гасится сам; сеть, озвучка и распознавание подставные. В vitest не входит.
import { mkdirSync } from 'node:fs'
import { startServer, launch, mockNet, probes, AWARDS } from './e2e-env.mjs'
import { drive, sleep } from './e2e-driver.mjs'
import { SCENARIOS } from './e2e-scenarios.mjs'

const SHOTS = process.env.E2E_SHOTS || '/tmp/final-e2e'
const PARALLEL = Number(process.env.E2E_PARALLEL || 3)
mkdirSync(SHOTS, { recursive: true })
const only = process.argv.slice(2)
const list = SCENARIOS.map((s, i) => ({ ...s, n: i + 1 })).filter(s => !only.length || only.some(o => String(s.n) === o || s.name.includes(o)))

const { server, url } = await startServer()
const browser = await launch()

/** Одна вкладка сценария: свои localStorage, сеть и счётчики */
async function session(s, fn) {
  const context = await browser.newContext({ viewport: { width: 375, height: 812 }, deviceScaleFactor: 2, hasTouch: false })
  if (!s.micDenied) await context.grantPermissions(['microphone'])
  const net = { calls: [], fail: { ...s.fail }, hang: { ...s.hang } }
  await mockNet(context, net)
  await context.addInitScript(probes, { user: !s.guest, micDenied: !!s.micDenied })
  const page = await context.newPage()
  const errors = [], log = []
  page.on('pageerror', e => errors.push(`pageerror: ${e.message}`))
  page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|ERR_|\[XP\]|\[TICKET\]|\[STARS\]|\[STREAK\]|WebSocket|\[vite\]/.test(m.text())) errors.push(`console: ${m.text().slice(0, 200)}`) })
  if (s.cpu) await (await context.newCDPSession(page)).send('Emulation.setCPUThrottlingRate', { rate: s.cpu })
  const api = {
    page, net, log,
    url: `${url}?d=${s.d ?? 'breakfast'}&visit=${s.visit ?? 1}${s.npc ? `&npc=${s.npc}` : ''}${s.micDenied ? '&mic=denied' : ''}`,
    open: async () => { await page.goto(api.url); await page.waitForFunction(() => window.__final, null, { timeout: 60000 }) },
    drive: (plan = {}, o = {}) => drive(page, plan, { log, ...o }),
    awards: () => Object.fromEntries(AWARDS.map(r => [r, net.calls.filter(c => c.rpc === r).length]).filter(([, n]) => n)),
    stars: () => net.calls.filter(c => c.rpc === 'save_lesson_stars').at(-1)?.args?.p_stars ?? null,
    checkpoint: () => page.evaluate(() => Object.values(JSON.parse(localStorage.getItem('pithy_final_cp_v1') || '{}'))[0] ?? null),
  }
  try {
    await api.open()
    await fn(api)
    // после выхода: ни живых звуков, ни микрофона, ни тикающих интервалов
    await sleep(3500)
    const left = await page.evaluate(() => ({ media: [...window.__live.media].filter(a => !a.paused && !a.ended && !a.muted).length, sources: window.__live.sources.size, tracks: [...window.__live.tracks].filter(t => t.readyState === 'live').length, intervals: [...window.__live.intervals.values()].filter(t => !/@vite\/client|_startAutoRefresh/.test(t)), nodes: document.getElementById('root').childElementCount, voice: document.querySelectorAll('.dlgFinal').length }))
    if (!left.voice && (left.media || left.sources || left.tracks || left.intervals.length)) errors.push(`после выхода живы: ${JSON.stringify(left)}`)
    if (errors.length) throw new Error([...new Set(errors)].slice(0, 4).join(' ;; '))
    return { n: s.n, name: s.name, ok: true, note: `${api.stars() ?? '—'}★ ${JSON.stringify(api.awards())}` }
  } catch (e) {
    const shot = `${SHOTS}/e2e-${s.n}.png`
    await page.screenshot({ path: shot }).catch(() => {})
    return { n: s.n, name: s.name, ok: false, note: `${e.message.split('\n')[0]} | этапы: ${log.join(', ')} | снимок ${shot}` }
  } finally { await context.close() }
}

const results = []
const queue = [...list]
const t0 = Date.now()
await Promise.all(Array.from({ length: PARALLEL }, async () => {
  for (let s = queue.shift(); s; s = queue.shift()) {
    const t = Date.now()
    const r = await session(s, s.run)
    results.push(r)
    console.log(`${r.ok ? 'ок  ' : 'СБОЙ'} ${String(r.n).padStart(2)} ${r.name} (${Math.round((Date.now() - t) / 1000)} с) ${r.note}`)
  }
}))
results.sort((a, b) => a.n - b.n)
console.log(`\n| № | сценарий | итог |\n|---|---|---|\n${results.map(r => `| ${r.n} | ${r.name} | ${r.ok ? 'ок' : 'СБОЙ'} |`).join('\n')}`)
console.log(`\n${results.filter(r => r.ok).length} из ${results.length} за ${Math.round((Date.now() - t0) / 1000)} с`)
await browser.close()
await server.close()
process.exit(results.every(r => r.ok) ? 0 : 1)
