import { describe, it, expect, vi } from 'vitest'
import { readFileSync } from 'node:fs'
import { introLadder, normalizeLadderSetting, LADDER_MIN, LADDER_MAX } from './introLadder.js'
import { introPlan, buildIntroGame, INTRO_SEED } from './introPlan.js'
import { introReady } from './introReady.js'
import { introOutcome, levelTaken, topLevel } from './introOutcome.js'
import { setRuReady } from '../raceRu.js'
import { finishIntro, sayIntroDone, onIntroResult, onIntroSaid, INTRO_DONE_LINE, INTRO_TRIES } from './introFinish.js'
import { INTRO_LINES, INTRO_LINE_IDS, INTRO_GAME_IDS } from './introLines.js'
import { STORY_LINES } from './introStoryLines.js'
import { INTRO_ROUND, MODES, RACE_ROUNDS } from '../raceOnly.js'
import { sprintWords, catchWords } from '../raceWords.js'
import { raceStartId } from '../raceTexts.js'
import { buildRaceActs } from '../raceRecipe.js'
import { buildRaceStages } from '../raceStages.js'
import { openingPlan, INTRO_LAUNCH_WORD, LAUNCH_WORD } from '../raceOpening.js'
import { RACE_START_LEAD_MS } from '../raceStartTrace.js'
import { hasWord } from '../raceLineWord.js'
import { RACE_LINE_IDS } from '../raceLines.js'
import { miaFor } from '../mia/miaConfig.js'
import { memoryOn } from '../raceMemory.js'
import { CAT_LINES, MAX_LINE_CHARS } from '../../player/modules/rotate-phone/wordLaneCatLines.js'
import { TTS_OF, ttsProblem } from '../../rehearsal/tts/ttsText.js'
import { normalizePlan } from '../../rehearsal/rehearsalPlan.js'
import { wordsPlan } from '../../player/modules/rotate-phone/wordLaneStart.js'
import { CURRICULA, LESSONS, BASE } from '../plan/racePlanTestData.js'
import { INTRO_TEXTS, mistakesText, mistakesToSeed } from '../../../shared/lib/intro/introTexts.js'

// Игра-знакомство (первая игра «Встряхни память» нового пользователя): лесенка → план → стадии → итог. И главное: обычная игра от флага intro не меняется.
const ALL = ['nice', 'meet', 'you', 'where', 'from', 'how', 'old', 'good', 'morning', 'thank', 'see', 'later']
const audio = (words = ALL) => new Map(words.flatMap(w => [[w, { url: 'u' }], [`ru:пер-${w}`, { url: 'u' }]]))
const DIFF = { m1: 1, m3: 1, m5: 1, m2: 2, m4: 2, m6: 3 }
const deps = (over = {}) => ({ curricula: CURRICULA.map(m => ({ ...m, difficulty_admin: DIFF[m.id] ?? 1 })), lessons: LESSONS, wordAudio: audio(), errors: [], ...over })
const read = f => readFileSync(new URL(f, import.meta.url), 'utf8')

describe('лесенка слов', () => {
  it('автоподбор: 6–12 озвученных слов опубликованных модулей, от простых к трудным, у каждого модуль и урок-слово', () => {
    const l = introLadder(deps())
    expect(l.ok).toBe(true); expect(l.source).toBe('auto'); expect(l.dropped).toEqual([])
    expect(l.ladder.length).toBeGreaterThanOrEqual(LADDER_MIN); expect(l.ladder.length).toBeLessThanOrEqual(LADDER_MAX)
    expect(l.ladder.map(w => w.step)).toEqual([...l.ladder.map(w => w.step)].sort((a, b) => a - b))
    for (const w of l.ladder) { expect(w.translation).toBe(`пер-${w.text}`); expect(w.moduleId).toBeTruthy(); expect(w.lessonId).toBe(`l-${w.text}`); expect(['A1', 'A2', 'B1', 'B2']).toContain(w.level) }
    expect(new Set(l.ladder.map(w => w.text)).size).toBe(l.ladder.length)
    expect(l.ladder.map(w => w.text)).not.toContain('good-from-draft'); expect(introLadder(deps())).toEqual(l) // одинаково для всех: случайности нет
  })
  it('настройка главнее: порядок и уровни из неё; негодные слова пропущены с причиной; мало годных — автоподбор', () => {
    const setting = { v: 1, words: [{ word: 'Nice', level: 'A1' }, { word: 'good', level: 'A1' }, { word: 'meet', level: 'A2' }, { word: 'old', level: 'A2' }, { word: 'morning', level: 'B1' }, { word: 'thank', level: 'B1' }, { word: 'later', level: 'B2' }, { word: 'zzz', level: 'B2' }] }
    const l = introLadder(deps(), setting)
    expect(l.source).toBe('setting'); expect(l.ladder.map(w => `${w.text} ${w.level}`)).toEqual(['nice A1', 'good A1', 'meet A2', 'old A2', 'morning B1', 'thank B1', 'later B2'])
    expect(l.dropped.map(d => d.word)).toEqual(['zzz']); expect(l.dropped[0].why).toBeTruthy()
    const few = introLadder(deps(), { v: 1, words: [{ word: 'nice', level: 'A1' }, { word: 'zzz', level: 'A2' }] })
    expect(few.ok).toBe(true); expect(few.source).toBe('auto')
    expect(normalizeLadderSetting('мусор')).toEqual([]); expect(normalizeLadderSetting({ words: [{ word: ' Meet ', level: 'a2' }, { word: '', level: 'A1' }, { word: 'meet', level: 'B1' }] }).map(w => w.word)).toEqual(['meet'])
  })
  it('игра не собирается: нет сети — offline, мало озвученных слов — few', () => {
    expect(introLadder({ curricula: [], lessons: [], wordAudio: new Map(), errors: ['curricula: сеть'] })).toMatchObject({ ok: false, why: 'offline', ladder: [] })
    expect(introLadder(deps({ wordAudio: audio(['nice', 'meet']) }))).toMatchObject({ ok: false, why: 'few' })
    expect(buildIntroGame(deps({ wordAudio: audio(['nice']) }))).toMatchObject({ ok: false, why: 'few', plan: null })
  })
  it('introReady: грузит данные и настройку, никогда не бросает; ответ — тот же, что у buildIntroGame, плюс deps', async () => {
    const log = vi.fn()
    const ok = await introReady({ loadDeps: async () => deps(), loadSetting: async () => null, log })
    expect(ok.ok).toBe(true); expect(ok.plan.intro).toBe(true); expect(ok.deps.lessons).toBe(LESSONS); expect(log.mock.calls[0][0]).toContain('[intro] знакомство: лесенка (автоподбор)')
    expect(await introReady({ loadDeps: async () => { throw new Error('сеть') }, loadSetting: async () => null, log })).toMatchObject({ ok: false, why: 'offline', plan: null })
    expect((await introReady({ loadDeps: async () => deps(), loadSetting: async () => { throw new Error('нет прав') }, log })).ok).toBe(true)
  })
})

describe('план и стадии игры-знакомства', () => {
  const game = buildIntroGame(deps()), plan = game.plan
  it('план: обычная игра в режиме «знакомство» — только один проход и итог; память не пишет; семя одно на всех', () => {
    expect(plan).toMatchObject({ game: 'race', round: INTRO_ROUND, intro: true, starter: true, source: 'memory', seed: INTRO_SEED })
    expect(MODES[INTRO_ROUND]).toEqual(['catch']); expect(RACE_ROUNDS.map(r => r.id ?? r)).not.toContain(INTRO_ROUND) // в списках раундов стенда режима нет
    expect(memoryOn(plan)).toBe(false)
    expect(buildRaceActs(plan, false).acts.map(a => a.id)).toEqual(['catch', 'summary']); expect(buildRaceActs(plan, true).acts.map(a => a.id)).toEqual(['catch', 'summary'])
    expect(buildRaceActs(plan, false, true).acts[0].brief).toBe('скажи перевод слова'); expect(buildRaceActs(plan, true).acts[0].brief).toBe('выбери перевод слова'); expect(buildRaceActs({ ...plan, intro: undefined, round: 'catch' }, true).acts[0].brief).toBe('теперь тапай перевод')
    expect(buildRaceActs(plan, false, true).acts[0].line).toBeNull(); expect(buildRaceActs(plan, true).acts[0].line).toBeNull() // про «наоборот» Пит не говорит: разворота нет
    expect(introPlan([])).toBeNull()
  })
  it('слова обоих проходов — лесенка как есть: от простых к трудным, без перемешивания и чужих слов; три дорожки', () => {
    const want = game.ladder.map(w => w.text)
    expect(sprintWords(plan).map(w => w.text)).toEqual(want); expect(catchWords(plan).map(w => w.text)).toEqual(want)
    expect(sprintWords(plan).map(w => w.lane)).toEqual(want.map((_, i) => i % 3)); expect(catchWords(plan).every(w => !w.trap)).toBe(true)
  })
  it('стадии: один проход (английское слово → перевод) и итог; разворота и его реплик нет; Мии в знакомстве нет — при ошибке игра идёт дальше', () => {
    for (const tap of [false, true]) {
      const { stages } = buildRaceStages({ plan, tap })
      const sids = stages.map(s => s.sid)
      expect(sids.filter(s => !/3/.test(s))).toEqual(['catch-ann', 'catch', 'summary'])
      expect(stages.some(s => /race_reverse/.test(s.line ?? ''))).toBe(false)
      expect(sids.some(s => /sprint|phrases|boss|climb|descent/.test(s))).toBe(false)
      const round = stages.find(s => s.sid === 'catch')
      expect(round.words.map(w => w.text)).toEqual(game.ladder.map(w => w.text)); expect(round.step.tapOnly).toBe(true) // русская модель слуха в тесте не готова — тап
    }
    setRuReady(true)
    try {
      const { stages } = buildRaceStages({ plan, tap: false })
      expect(stages.map(s => s.sid).filter(s => !/3/.test(s))).toEqual(['catch-sw', 'catch-ann', 'catch', 'summary']) // голосом: сначала слух переключается на русский
      expect(stages.some(s => /race_reverse/.test(s.line ?? ''))).toBe(false); expect(stages.find(s => s.sid === 'catch').step.lang).toBe('ru')
    } finally { setRuReady(false) }
    expect(miaFor(plan, { getItem: () => null })).toBe(false); expect(miaFor(null, { getItem: () => null })).toBe(true); expect(miaFor({ game: 'race' }, { getItem: () => null })).toBe(true) // обычная игра — Мия как была
    const acts = read('../useRaceActs.js')
    expect(acts.match(/miaFor\(plan\)/g)).toHaveLength(3) // событие Мии, «Мия придёт следом» и маршрут после прохода — все три спрашивают план
  })
  it('реплики: своё вступление по режиму; плашка этапа — на слове «пойму» (в тексте нет «запускаю»)', () => {
    expect(raceStartId(false, plan, true)).toBe('intro_start'); expect(raceStartId(true, plan, true)).toBe('intro_start_tap'); expect(raceStartId(false, plan, false)).toBe('intro_start_tap') // голос без русского слуха — игра идёт тапом, и говорит Пит про «выбираешь»
    const lines = Object.fromEntries(CAT_LINES.map(l => [l.id, { text: l.text, url: 'u', duration: 3 }]))
    for (const id of ['intro_start', 'intro_start_tap']) { expect(hasWord(lines[id], INTRO_LAUNCH_WORD)).toBe(true); expect(hasWord(lines[id], LAUNCH_WORD)).toBe(false) }
    for (const tap of [false, true]) {
      const id = 'intro_start_tap', o = openingPlan(plan, lines, 1, tap), at = lines[id].text.toLowerCase().indexOf('пойму') / lines[id].text.length
      expect(o.startMs).toBe(3000); expect(o.early).toBe(true)
      expect(o.plateAt).toBe(RACE_START_LEAD_MS + Math.round(3000 * at)); expect(o.plateAt).toBeGreaterThan(RACE_START_LEAD_MS + 2000) // плашка — в последней трети фразы, а не с её начала
    }
    const src = read('../../rehearsal/useRehearsalActs.js')
    expect(src).toContain("plan?.intro ? raceStartId(undefined, plan)"); expect(src).toContain("plan?.intro ? 'intro_done'")
  })
})

describe('обычная игра от знакомства не меняется', () => {
  const base = normalizePlan({ ...BASE, game: 'race', words: ['nice', 'meet', 'where', 'from', 'how', 'old', 'good'].map(w => ({ text: w, translation: `пер-${w}` })) })
  it('план без флага: intro нет, вступление и якорь плашки прежние, слова прохода B перемешаны по семени', () => {
    expect(base.intro).toBeUndefined(); expect(normalizePlan({ ...BASE, game: 'race', intro: 'да' }).intro).toBeUndefined() // только intro: true
    expect(raceStartId(false, base)).toBe('race_start'); expect(raceStartId(true, base)).toBe('race_start_tap'); expect(raceStartId(false)).toBe('race_start'); expect(raceStartId(true, null)).toBe('race_start_tap')
    const a = sprintWords(base).map(w => w.text), b = catchWords(base).map(w => w.text)
    expect([...b].sort()).toEqual([...a].sort()); expect(catchWords({ ...base, intro: true }).map(w => w.text)).toEqual(sprintWords({ ...base, intro: true }).map(w => w.text))
    expect(b).not.toEqual(a) // у обычной игры порядок B — свой (по семени)
  })
  it('каталог: реплики знакомства — свой список с ключами intro_*, список реплик гонки прежний; правила текста те же', () => {
    expect(INTRO_LINE_IDS.slice(0, 12)).toEqual(['intro_start', 'intro_start_tap', 'intro_pass', 'intro_pass_tap', 'intro_done', 'intro_invite_hi', 'intro_invite_name', 'intro_invite', 'intro_invite_again', 'intro_later_ok', 'intro_later_back', 'intro_later_why']); expect(INTRO_LINE_IDS.slice(12)).toEqual(STORY_LINES.map(l => l.id)); expect(INTRO_LINE_IDS).toHaveLength(29); expect(INTRO_GAME_IDS).toEqual(['intro_start', 'intro_start_tap', 'intro_pass', 'intro_pass_tap', 'intro_done']) // после intro_done — реплики слайда ленты, в игре не звучат
    expect(RACE_LINE_IDS.some(id => id.startsWith('intro_'))).toBe(false)
    const ids = CAT_LINES.map(l => l.id)
    for (const id of INTRO_LINE_IDS) expect(ids).toContain(id)
    for (const l of INTRO_LINES) { expect(l.text).not.toMatch(/[.…!—–]/); expect(l.text.length).toBeLessThanOrEqual(MAX_LINE_CHARS); expect(l.when).toBeTruthy(); expect(TTS_OF[l.id]).toBe(l.tts); expect(ttsProblem(l.text, l.tts)).toBeFalsy() }
    const t = Object.fromEntries(INTRO_LINES.map(l => [l.id, l.tts]))
    expect(t.intro_start).toBe('Давай проверим, какие слова ты уже знаешь. Я говорю слово, ты говоришь перевод. Ошибаться можно: так я пойму, с чего начать.')
    expect(t.intro_start_tap).toBe('Давай проверим, какие слова ты уже знаешь. Я говорю слово, ты выбираешь перевод. Ошибаться можно: так я пойму, с чего начать.')
    expect(t.intro_done).toBe('Отлично! Теперь я знаю, с чего начать.')
    expect(INTRO_LINES.some(l => /Ми[яюи]/.test(l.text))).toBe(false) // про Мию Пит не говорит (решение владельца)
  })
  it('прогрев звука: реплики знакомства качаются только в игре-знакомстве — обычная игра их не трогает, даже когда они озвучены', () => {
    const lines = Object.fromEntries(CAT_LINES.map(l => [l.id, { text: l.text, url: `u/${l.id}`, duration: 2 }]))
    const cfg = plan => ({ plan, chunks: ['nice'], confusers: [], extraWords: [], translations: [], firstLines: [plan.intro ? 'intro_start' : 'race_start', 'race_sprint'] })
    const keys = w => [...w.now, ...w.late].map(x => x.key)
    const usual = wordsPlan({ cfg: cfg(base), lines }), intro = wordsPlan({ cfg: cfg(buildIntroGame(deps()).plan), lines })
    expect(keys(usual).some(k => k.startsWith('line:intro_'))).toBe(false); expect(usual.now[0].key).toBe('line:race_start'); expect(usual.firstCount).toBe(1)
    expect(keys(usual).filter(k => k.startsWith('line:'))).toHaveLength(CAT_LINES.length - INTRO_LINES.length)
    expect(intro.now[0].key).toBe('line:intro_start'); expect(intro.firstCount).toBe(1); expect(keys(intro)).toEqual(expect.arrayContaining(['line:intro_done', 'line:race_reverse']))
  })
  it('директор: ветка знакомства — только при plan.intro; Мию выключает только plan.intro', () => {
    const acts = read('../useRaceActs.js')
    expect(acts).toContain('if (plan.intro) finishIntro('); expect(acts.match(/plan\.intro/g)).toHaveLength(1)
    expect(read('../mia/miaConfig.js')).toContain('!plan?.intro && miaOn(storage)')
    expect(read('../raceOpening.js')).toContain('plan.intro ? INTRO_LAUNCH_WORD : LAUNCH_WORD')
  })
})

describe('итог игры', () => {
  const ladder = buildIntroGame(deps()).ladder
  const first = (hit, miss, extra = {}) => ({ first: [{ hit, miss, ms: 1000, ...extra }] })
  const res = { weak: ladder.map((w, i) => ({ text: w.text, acc: { pct: i === 1 ? 0 : i === 4 ? 45 : 90, b: i === 1 ? first(0, 0) : i === 4 ? first(1, 1, { wrong: 1 }) : first(1, 0) } })) }
  it('слова-ошибки — слабые первыми, у каждого ключ слова, модуль и урок для записи в память; сигнал уровня и метрики', () => {
    const o = introOutcome(res, ladder, { tap: false, ru: true })
    expect(o.mode).toBe('voice'); expect(o.words).toHaveLength(ladder.length)
    expect(o.mistakes.map(w => w.word)).toEqual([ladder[1].text, ladder[4].text])
    expect(o.mistakes[0]).toMatchObject({ a: null, b: 'late', moduleId: ladder[1].moduleId, lessonId: ladder[1].lessonId, translation: ladder[1].translation })
    expect(o.mistakes[1]).toMatchObject({ a: null, b: 'wrong' })
    expect(o.signal.type).toBe('intro'); expect(o.signal.obs).toHaveLength(ladder.length * 2); expect(o.signal.obs.map(x => x.axis)).toEqual([...ladder.map(() => 'vocab'), ...ladder.map(() => 'ear')])
    expect(o.metrics).toMatchObject({ words: ladder.length, ok: ladder.length - 2, wrong: 1, late: 1, partial: false }); expect(JSON.stringify(o).length).toBeLessThan(12000)
    expect(o.xp).toBe(2 * (ladder.length - 1)) // принятых пилюль — все, кроме промолчанной
  })
  it('правило уровня: верных больше половины слов уровня — уровень взят целиком, иначе — целиком нет; верхний — взятый подряд от простого', () => {
    const t = (step, ...rs) => rs.map(result => ({ step, result }))
    expect(levelTaken([...t(1, 'ok', 'ok', 'wrong'), ...t(2, 'ok', 'late', 'wrong'), ...t(3, 'ok', 'ok', 'ok')])).toEqual({ A1: true, A2: false, B1: true })
    expect(levelTaken([...t(1, 'ok', 'wrong'), ...t(2, 'ok', 'ok'), ...t(4, 'ok'), ...t(3, 'late')])).toEqual({ A1: false, A2: true, B1: false, B2: true }) // два слова — нужны оба; одно — оно само
    expect(levelTaken([])).toEqual({})
    expect(topLevel({ A1: true, A2: true, B1: false, B2: true })).toBe('A2'); expect(topLevel({ A1: false, A2: true })).toBeNull(); expect(topLevel({ A2: true, B1: true })).toBe('B1'); expect(topLevel({})).toBeNull()
    const lad = ['A1', 'A1', 'A1', 'A2', 'A2', 'A2'].map((level, i) => ({ text: `w${i}`, translation: `п${i}`, level, step: level === 'A1' ? 1 : 2 }))
    const got = introOutcome({ weak: lad.map((w, i) => ({ text: w.text, acc: { pct: 50, b: [0, 3, 4].includes(i) ? first(0, 1) : first(1, 0) } })) }, lad, { tap: true })
    expect(got.metrics).toMatchObject({ taken: { A1: true, A2: false }, level: 'A1' })
    expect(got.signal.obs.filter(x => x.axis === 'vocab').map(x => x.ok)).toEqual([true, true, true, false, false, false]) // ошибка во взятом A1 не тянет вниз, попадание в невзятом A2 — вверх
    expect(got.mistakes.map(w => w.word).sort()).toEqual(['w0', 'w3', 'w4']) // в память идут настоящие ошибки, а не «по правилу»
  })
  it('режим: «Пальцами» и голос без русской модели слуха — tap; без счёта — всё «не сыграно»', () => {
    expect(introOutcome(res, ladder, { tap: true }).mode).toBe('tap'); expect(introOutcome(res, ladder, { tap: false, ru: false })).toMatchObject({ mode: 'tap', tapA: true, tapB: true })
    const none = introOutcome(null, ladder)
    expect(none.mistakes).toEqual([]); expect(none.words.every(w => w.a === null && w.b === null)).toBe(true); expect(none.metrics.partial).toBe(true); expect(none.metrics.level).toBeNull()
  })
  it('finishIntro: счёт уходит слою, Пит говорит одну реплику без прощания; по её концу — сигнал «можно вести дальше»', () => {
    const got = [], said = vi.fn(), off1 = onIntroResult(x => got.push(x)), off2 = onIntroSaid(said)
    let end = null
    const say = vi.fn((id, o) => { end = o.onEnd; return true })
    finishIntro({ plan: { intro: true }, res, say, tap: true, ru: false })
    expect(got).toEqual([{ plan: { intro: true }, res, tap: true, ru: false }]); expect(say).toHaveBeenCalledTimes(1); expect(say.mock.calls[0][0]).toBe(INTRO_DONE_LINE)
    expect(said).not.toHaveBeenCalled(); end(); end(); expect(said).toHaveBeenCalledTimes(1)
    finishIntro({ plan: {}, res, say: null, tap: false, ru: true }); expect(said).toHaveBeenCalledTimes(2) // Пит в коробке Мии: реплики нет, сигнал сразу
    off1(); off2(); finishIntro({ plan: {}, res, say: null, tap: false, ru: true }); expect(got).toHaveLength(2); expect(said).toHaveBeenCalledTimes(2)
  })
  it('Пит занят — реплику пробуем несколько раз; не вышло — сигнал всё равно один; отмена снимает попытки', () => {
    const timers = []; const setTimer = fn => { timers.push(fn); return timers.length }, clearTimer = vi.fn()
    const end = vi.fn(), busy = vi.fn(() => false)
    sayIntroDone(busy, end, { setTimer, clearTimer })
    while (timers.length) timers.shift()()
    expect(busy).toHaveBeenCalledTimes(INTRO_TRIES); expect(end).toHaveBeenCalledTimes(1)
    const end2 = vi.fn(), stop = sayIntroDone(busy, end2, { setTimer, clearTimer }); stop(); while (timers.length) timers.shift()()
    expect(end2).not.toHaveBeenCalled(); expect(clearTimer).toHaveBeenCalled()
  })
})

describe('тексты ленты и вкладки (этапы 3–4)', () => {
  it('приглашение, отказ, рассказ и кнопки — тексты владельца', () => {
    expect(INTRO_TEXTS.invite).toContain('Привет! Я Пит.'); expect([INTRO_TEXTS.play, INTRO_TEXTS.later, INTRO_TEXTS.toFeed]).toEqual(['Играем', 'Не сейчас', 'В ленту'])
    expect(INTRO_TEXTS.declined).toMatch(/^Хорошо, сыграем позже\. Вернуться можно в любой момент/); expect(INTRO_TEXTS.story).toHaveLength(4)
  })
  it('про слова-ошибки: нет — похвала; до трёх — поимённо; больше — «несколько слов»; в память — не больше четырёх, слабые первыми', () => {
    expect(mistakesText([])).toBe(INTRO_TEXTS.mistakesNone)
    expect(mistakesText([{ word: 'meet' }, { word: 'old' }])).toBe('Я уже положил сюда слова, которые дались тебе труднее: meet, old. С них и начнём.')
    expect(mistakesText(['a', 'b', 'c', 'd'], 6)).toBe(INTRO_TEXTS.mistakesMany); expect(mistakesText(['a', 'b'], 6)).toBe(INTRO_TEXTS.mistakesMany)
    const six = [1, 2, 3, 4, 5, 6].map(n => ({ word: `w${n}`, lessonId: `l${n}` }))
    expect(mistakesToSeed(six)).toEqual(six.slice(0, 4)); expect(mistakesToSeed(null)).toEqual([])
  })
})
