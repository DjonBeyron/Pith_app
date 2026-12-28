// «Ученик» сквозного прогона: смотрит на экран финала и делает следующий ход. plan — как он себя ведёт (e2e-scenarios.mjs). Возвращает, когда финал закрыт или пройден.
export const sleep = ms => new Promise(r => setTimeout(r, ms))

const look = () => {
  const q = s => document.querySelector(s)
  const on = el => !!el && !el.disabled && !el.closest('[inert]') && el.getClientRects().length > 0 && getComputedStyle(el).visibility !== 'hidden'
  const journal = window.__final.journal()
  const phases = [...journal.matchAll(/ phase +(\{.*\})/g)]
  const last = phases.length ? JSON.parse(phases.at(-1)[1]) : null
  const circle = [...document.querySelectorAll('.playerSceneCircle')].at(-1)
  const pills = [...document.querySelectorAll('[data-testid^="lesson-pill-"]')]
  return {
    closed: window.__final.closed, passed: window.__final.passed, done: window.__final.done,
    stale: !!q('[data-testid="dialog-resume"]'), pass: q('.dlgPass')?.dataset.testid ?? null,
    summary: q('.lessonSummaryOverlayVisible') ? { warn: !!q('[data-testid="summary-warn"]'), retry: on(q('.summaryRetryBtn')) } : null,
    lesson: q('[data-testid="pit-lesson"]') ? { dots: [...document.querySelectorAll('.plsnDots i')].map(i => Number(i.dataset.v || 0)), pills: pills.map(p => ({ text: p.querySelector('b').textContent, s: p.dataset.s ?? '', on: on(p) })) } : null,
    scene: !!q('.dlg'), bell: !!q('.dlgBell.is-wait'), type: q('[data-testid="dialog-type-toggle"]') ? { on: on(q('[data-testid="dialog-type-toggle"]')), pressed: q('[data-testid="dialog-type-toggle"]').getAttribute('aria-pressed') === 'true' } : null,
    pizza: !!q('[data-testid="dialog-pizza-box"][role="button"]'), options: [...document.querySelectorAll('.dlgVisual.is-up [data-option], .dlgOption, .dlgVisItem')].length,
    turn: last?.phase === 'listening' ? last.turn : null, moves: [...journal.matchAll(/ you +\{/g)].length,
    choice: [...document.querySelectorAll('[data-testid="dialog-choice"].chooseWordPanelVisible button:not([disabled])')].map(b => b.dataset.testid),
    circle: circle ? { status: circle.dataset.status, count: document.querySelectorAll('.playerSceneCircle').length } : null,
    card: on(q('[data-testid="dialog-chat-btn"]')) && !window.__final.done.length,
    finish: [...document.querySelectorAll('button')].some(b => b.textContent.trim() === 'Итог' && on(b)),
    rows: document.querySelectorAll('.playerMsgRow, .playerSceneCircle').length,
    wide: document.documentElement.scrollWidth - window.innerWidth,
    hints: /опоры хода/.test(journal) ? [...journal.matchAll(/опоры хода «(.+?)»/g)].at(-1)[1] : null,
  }
}

async function press(page, selector, plan) {
  const el = page.locator(selector).first()
  try {
    if (!plan.double) { await el.click({ timeout: 1500 }); return true }
    await el.evaluate(async n => { n.click(); await new Promise(r => setTimeout(r, 16)); n.click() }) // два касания подряд (16 мс) — защита должна быть в самом приложении
    await el.click({ timeout: 300, force: true }).catch(() => {})
    return true
  } catch { return false }
}

/** stop(view) — досрочный выход сценария (например «ушёл из репетиции»): вернуть true */
export async function drive(page, plan, { stop = null, stallMs = 45000, limitMs = 420000, log = [] } = {}) {
  const t0 = Date.now()
  let sig = '', changed = Date.now(), tried = new Map(), bellDone = false, stage = ''
  for (;;) {
    const v = await page.evaluate(look)
    if (v.wide > 0) throw new Error(`горизонтальный скролл ${v.wide}px (${stage})`)
    const now = JSON.stringify([v.closed, v.passed, v.pass, v.summary, v.lesson, v.turn, v.moves, v.choice, v.circle, v.rows, v.pizza, v.scene, v.type, v.finish])
    if (now !== sig) { sig = now; changed = Date.now() }
    if (v.closed || v.passed) return v
    const st = v.summary ? 'итог' : v.lesson ? 'репетиция' : v.pass ? 'переход' : v.scene ? 'кафе' : v.done.length ? 'разбор' : 'чат'
    if (st !== stage) { stage = st; log.push(`${Math.round((Date.now() - t0) / 1000)}с ${st}`); await plan.onStage?.(page, st, v) }
    if (stop && await stop(v)) return v
    if (Date.now() - changed > stallMs) throw new Error(`зависание ${stallMs / 1000} с: этап «${stage}», ${now.slice(0, 500)}`)
    if (Date.now() - t0 > limitMs) throw new Error(`не уложился в ${limitMs / 1000} с, этап «${stage}»`)
    if (v.stale) await press(page, '[data-testid="dialog-resume"]', plan)
    else if (v.summary) {
      if (plan.onSummary && await plan.onSummary(page, v) === false) return v
      if (v.summary.warn && v.summary.retry && !plan.keepWarn) { await sleep(300); await press(page, '.summaryRetryBtn', plan); await sleep(700) }
      else if (!v.summary.warn || plan.keepWarn) { await sleep(plan.double ? 50 : 500); await press(page, '.summaryCloseBtn', plan) }
    } else if (v.lesson) await rehearse(page, v, plan, tried)
    else if (v.scene && !v.pass) bellDone = await cafe(page, v, plan, tried, bellDone)
    else if (v.choice.length) {
      const id = v.choice.includes('dialog-choice-lesson') && !plan.skipLesson ? 'dialog-choice-lesson' : 'dialog-choice-cafe'
      await press(page, `[data-testid="${id}"]`, plan)
    } else if (v.card) await press(page, '[data-testid="dialog-chat-btn"]', plan)
    else if (v.finish) await press(page, 'button:has-text("Итог")', plan)
    else if (v.circle && v.circle.status === 'idle' && !(v.done.length && plan.skipLastCircle)) {
      const key = `circle${v.circle.count}`
      if (Date.now() - (tried.get(key) ?? 0) > 4000) { tried.set(key, Date.now()); await page.locator('.playerSceneCircle').last().click({ timeout: 1500 }).catch(() => {}) }
    }
    await sleep(250)
  }
}

async function rehearse(page, v, plan, tried) {
  const pills = v.lesson.pills
  const ear = pills.findIndex(p => p.s === 'lit ear')
  if (ear >= 0) {
    if (plan.lessonSilent) return
    await page.evaluate(t => window.__final.stubSay(t), pills[ear].text)
  } else if (pills.length && pills.every(p => p.s === '' && p.on)) {
    await press(page, '[data-testid="lesson-pill-0"]', plan)
    await sleep(300)
  }
}

async function cafe(page, v, plan, tried, bellDone) {
  if (v.bell) { await press(page, '.dlgBell', plan); await sleep(400); return true }
  if (v.pizza) { await press(page, '[data-testid="dialog-pizza-box"]', plan); return bellDone }
  if (!v.turn || !v.type?.on) return bellDone
  if (!v.type.pressed) { await press(page, '[data-testid="dialog-type-toggle"]', { ...plan, double: false }); await sleep(600); return bellDone }
  const key = `${v.turn}:${v.moves}`
  const seen = tried.get(key)
  if (seen === 'sent') return bellDone
  const n = tried.get(`n:${v.turn}`) ?? 0
  const used = plan.used ??= []
  const good = await page.evaluate(([id, list]) => window.__final.answerOf(id, list), [v.turn, used])
  const mode = plan.cafe?.(v, n) ?? 'good'
  if (mode === 'wait') return bellDone // молчим: отсчёт тишины должен показать пилюли
  const text = mode === 'junk' ? [...good.toLowerCase().replace(/[^a-z ]/g, '')].reverse().join('') : good
  tried.set(key, 'sent'); tried.set(`n:${v.turn}`, n + 1)
  if (mode === 'good') used.push(good)
  await sleep(350)
  await page.keyboard.type(text.toLowerCase().replace(/[^a-z' ]/g, ''), { delay: 5 })
  if (plan.double) { await page.keyboard.press('Enter'); await sleep(16); await page.keyboard.press('Enter') } else if (!await press(page, '[data-testid="dialog-send"]', plan)) tried.delete(key)
  await sleep(300)
  return bellDone
}
