// Заглушки для сценариев знакомства (e2e/newbie-intro.spec.js) на стенде «новый пользователь» (dev-сервер, сеть — newbieBackend.js).
// Саму игру «Встряхни память» здесь не играем (ей нужны модель распознавания речи и озвучка слов — её проходит свой стенд
// _stand/race/intro.html): два модуля приложения подменяются на уровне сети, остальное приложение — настоящее.
//  • introReady.js  → «игра собирается» (лесенка из восьми слов) или настоящий модуль (тогда на заглушке бэкенда слов мало — игра не собирается);
//  • IntroOverlay.jsx → экран с тремя кнопками: «сыграть» (introPlaying → introPlayed(итог) → onSaid(итог), как настоящий слой),
//    «бросить» (introPlaying → introAborted → onClose), «закрыть» (onClose без игры). Итог игры — window.__introOutcome.
import { curricula } from './newbieBackend.js'

const WORDS = ['keep', 'you', 'nice', 'thank', 'where', 'good', 'morning', 'later']

// Модули стенда со сложностью от админа: порядок админа начинается с трудных (3, 2, 1, 3, 2, 1…) — по первой фразе ленты видно,
// на какой уровень она целится. Номер фразы — в адресе её ролика (?n=…)
export const diffOf = n => 3 - (n % 3)
export const curriculaWithDifficulty = curricula.map((m, i) => ({ ...m, difficulty_admin: diffOf(i) }))

// Ступени слов лесенки (как у автоподбора: A1×4, A2×3, B1) и наблюдения для модели уровня — те же веса, что считает игра для
// ответов тапом (pitrace/intro/introResult.js): верно 0,6, мимо 0,8; ось слуха — ×0,7
const STEPS = [1, 1, 1, 1, 2, 2, 2, 3], AT = { 1: 0.2, 2: 0.4, 3: 0.6 }
const obsOf = mistakes => ['vocab', 'ear'].flatMap(axis => WORDS.map((w, i) => {
  const ok = !mistakes.includes(w), weight = (ok ? 0.6 : 0.8) * (axis === 'ear' ? 0.7 : 1)
  return { axis, at: AT[STEPS[i]], ok, weight: +weight.toFixed(3) }
}))
export const WEAK = ['where', 'good', 'morning', 'later'] // слабый результат: мимо во всех словах A2 и B1 (в модулях стенда этих слов нет)
export const STRONG = []                                   // сильный: всё верно

export const outcomeOf = (mistakes = ['keep', 'you']) => {
  const words = WORDS.map((w, i) => ({ word: w, translation: `пер-${w}`, level: 'A1', step: 1, moduleId: `nb-m${i}`, lessonId: `nb-l${i}`, a: mistakes.includes(w) ? 'wrong' : 'ok', b: 'ok', acc: mistakes.includes(w) ? 50 : 100 }))
  return { v: 1, mode: 'tap', tapA: true, tapB: true, xp: 2 * (16 - mistakes.length), signal: { type: 'intro', obs: obsOf(mistakes) }, metrics: { words: 16, ok: 16 - mistakes.length, wrong: mistakes.length }, words, mistakes: mistakes.map(m => words.find(w => w.word === m)) }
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
  mk('fake-intro-play', 'сыграть', () => { const o = window.__introOutcome; props.deps.api.introPlaying(); props.deps.api.introPlayed(o); setTimeout(() => { played = true; drop(); props.onSaid(o) }, 400) })
  mk('fake-intro-leave', 'бросить', () => { props.deps.api.introPlaying(); props.deps.api.introAborted(); drop(); props.onClose({ started: true, aborted: true }) })
  mk('fake-intro-close', 'закрыть', () => { drop(); props.onClose({ started: false, aborted: false }) })
  document.body.appendChild(box)
}
let played = false // игра сыграна: слой под окном итога остаётся смонтированным (как настоящий), но заново кнопки не рисует
export default function FakeIntroOverlay(p) { props = p; if (!played) queueMicrotask(mount); return null }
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

// Профиль вошедшего с колонками знакомства и уровня и RPC set_intro_result / set_level_profile / memory_seed_word — как на сервере (сведение по максимуму).
// seedOk: false — запись слова в память «не удалась» (ответ без ok)
// xp: false — сервер без миграции XP (функции claim_intro_xp нет)
export function introServer({ seedOk = true, xp = true } = {}) {
  const row = { id: 'nb-user-1', xp: 100, intro_xp: null, intro_done_at: null, intro_skipped_at: null, intro_declines: 0, intro_result: null, intro_offered_at: null, intro_played_at: null }
  const seeded = []
  return {
    row, seeded,
    // Профиль уровня приложение читает запросом .single() — ему нужна одна строка-объект, остальным чтениям — список
    tables: { user_profiles: query => (/ear_level/.test(query) ? row : [row]) },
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
      // Профиль уровня (shared/api/levelApi.js): сервер хранит присланное — при следующем открытии приложение читает его отсюда
      set_level_profile: body => { Object.assign(row, { ear_level: body?.p_ear, ear_sigma: body?.p_ear_sigma, vocab_level: body?.p_vocab, vocab_sigma: body?.p_vocab_sigma }); return null },
      // XP за игру-знакомство — как на сервере (миграция 20261229120000_intro_xp.sql): один раз на профиль, потолок 48, только сыгравшему
      claim_intro_xp: body => {
        if (!xp) return { message: 'Could not find the function public.claim_intro_xp', code: 'PGRST202' }
        if (row.intro_xp != null) return { ok: true, xp: row.intro_xp, repeat: true }
        if (!row.intro_played_at) return { ok: false, reason: 'not_played' }
        row.intro_xp = Math.min(48, Math.max(0, body?.p_xp ?? 0)); row.xp += row.intro_xp
        return { ok: true, xp: row.intro_xp, repeat: false }
      },
      memory_seed_word: body => { if (!seedOk) return { ok: false, reason: 'stub' }; seeded.push(body?.p_word); return { ok: true, word: body?.p_word, created: true } },
    },
  }
}
