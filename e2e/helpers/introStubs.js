// Заглушки для сценариев знакомства (e2e/newbie-intro.spec.js) на стенде «новый пользователь» (dev-сервер, сеть — newbieBackend.js).
// Саму игру «Встряхни память» здесь не играем (ей нужны модель распознавания речи и озвучка слов — её проходит свой стенд
// _stand/race/intro.html): два модуля приложения подменяются на уровне сети, остальное приложение — настоящее.
//  • introReady.js  → «игра собирается» (лесенка из восьми слов) или настоящий модуль (тогда на заглушке бэкенда слов мало — игра не собирается);
//  • IntroOverlay.jsx → экран с тремя кнопками: «сыграть» (introPlaying → introPlayed(итог) → onSaid(итог), как настоящий слой),
//    «бросить» (introPlaying → introAborted → onClose), «закрыть» (onClose без игры). Итог игры — window.__introOutcome.
const WORDS = ['keep', 'you', 'nice', 'thank', 'where', 'good', 'morning', 'later']

export const outcomeOf = (mistakes = ['keep', 'you']) => {
  const words = WORDS.map((w, i) => ({ word: w, translation: `пер-${w}`, level: 'A1', step: 1, moduleId: `nb-m${i}`, lessonId: `nb-l${i}`, a: mistakes.includes(w) ? 'wrong' : 'ok', b: 'ok', acc: mistakes.includes(w) ? 50 : 100 }))
  return { v: 1, mode: 'tap', tapA: true, tapB: true, signal: { type: 'intro', obs: [] }, metrics: { words: 16, ok: 16 - mistakes.length, wrong: mistakes.length }, words, mistakes: mistakes.map(m => words.find(w => w.word === m)) }
}

const READY_JS = `export const WHY_TEXT = {}
export async function introReady() { return { ok: true, why: null, source: 'auto', dropped: [], ladder: ${JSON.stringify(WORDS.map(w => ({ text: w, translation: `пер-${w}`, level: 'A1', step: 1 })))}, plan: {}, deps: {} } }
`
const OVERLAY_JS = `let props = {}, box = null
const drop = () => { box?.remove(); box = null }
function mount() {
  if (box) return
  box = document.createElement('div')
  box.dataset.testid = 'fake-intro'
  box.style.cssText = 'position:fixed;inset:0;z-index:999;background:#101216;display:flex;flex-direction:column;gap:14px;align-items:center;justify-content:center'
  const mk = (id, text, fn) => { const b = document.createElement('button'); b.dataset.testid = id; b.textContent = text; b.style.cssText = 'font-size:18px;padding:12px 20px'; b.onclick = fn; box.appendChild(b) }
  mk('fake-intro-play', 'сыграть', () => { const o = window.__introOutcome; props.deps.api.introPlaying(); props.deps.api.introPlayed(o); setTimeout(() => { drop(); props.onSaid(o) }, 400) })
  mk('fake-intro-leave', 'бросить', () => { props.deps.api.introPlaying(); props.deps.api.introAborted(); drop(); props.onClose({ started: true, aborted: true }) })
  mk('fake-intro-close', 'закрыть', () => { drop(); props.onClose({ started: false, aborted: false }) })
  document.body.appendChild(box)
}
export default function FakeIntroOverlay(p) { props = p; queueMicrotask(mount); return null }
`
const js = body => ({ status: 200, contentType: 'application/javascript', body })

// ready: true — «игра собирается»; false — настоящая проверка (на заглушке бэкенда не собирается)
export async function stubIntroModules(page, { ready = true, mistakes = ['keep', 'you'] } = {}) {
  if (ready) await page.route(/\/src\/features\/pitrace\/intro\/introReady\.js/, r => r.fulfill(js(READY_JS)))
  await page.route(/\/src\/features\/pitrace\/intro\/IntroOverlay\.jsx/, r => r.fulfill(js(OVERLAY_JS)))
  await page.addInitScript(o => { window.__introOutcome = o }, outcomeOf(mistakes))
}

// Сдвиг часов устройства на ms (следующий день и т. п.): Date.now() и new Date() без аргументов
export const shiftClock = (page, ms) => page.addInitScript(off => {
  const Real = Date
  if (Real.__shifted) return
  class Shifted extends Real {
    constructor(...a) { if (a.length) super(...a); else super(Real.now() + off) }
    static now() { return Real.now() + off }
  }
  Shifted.__shifted = true
  window.Date = Shifted
}, ms)

// Профиль вошедшего с колонками знакомства и RPC set_intro_result / memory_seed_word — как на сервере (сведение по максимуму).
// seedOk: false — запись слова в память «не удалась» (ответ без ok)
export function introServer({ seedOk = true } = {}) {
  const row = { id: 'nb-user-1', intro_done_at: null, intro_skipped_at: null, intro_declines: 0, intro_result: null, intro_offered_at: null, intro_played_at: null }
  const seeded = []
  return {
    row, seeded,
    tables: { user_profiles: () => [row] },
    rpc: {
      set_intro_result: body => {
        const s = body?.p_state ?? {}
        row.intro_declines = Math.max(row.intro_declines, s.declines ?? 0)
        row.intro_offered_at = s.offered_at ?? row.intro_offered_at
        row.intro_skipped_at = s.skipped_at ?? row.intro_skipped_at
        row.intro_played_at = row.intro_played_at ?? s.played_at ?? s.done_at ?? null
        row.intro_done_at = row.intro_done_at ?? s.done_at ?? null
        row.intro_result = s.result ?? row.intro_result
        return { ok: true, ...row }
      },
      memory_seed_word: body => { if (!seedOk) return { ok: false, reason: 'stub' }; seeded.push(body?.p_word); return { ok: true, word: body?.p_word, created: true } },
    },
  }
}
