import { INTRO_TEXTS } from '../../../shared/lib/intro/introTexts.js'
import { FEED_LINES_OF } from '../../pitrace/intro/introLines.js'
import { resolveSceneNode } from '../../scene/v2/sceneNode.js'

// Слайд Пита в ленте — НАСТОЯЩАЯ сцена формата сцен приложения (версия 2, одиночная: characters только a, scenePit.js), её играет
// штатный плеер сцен ленты (feed/scene/SlideScene.jsx → SceneRenderer → режиссёр): Пит дышит, моргает, шевелит хвостом и усами,
// говорит ртом по словам озвучки, меняет лицо, позу и эмоцию от реплики к реплике. Здесь только данные сцены — механики своей нет.
//  • реплики — текст владельца (introTexts.js) по предложениям; каждая — своя запись каталога голоса «Знакомство» (introLines.js);
//  • озвучена реплика (Админ → «Голос») — в сцену идут её файл и тайминги слов; нет — реплика идёт по таймеру, рот двигается, звука нет;
//  • кадр «селфи» (Пит крупно, наклон) — стили слайда (styles/intro-selfie.css) поверх штатного кадра ленты (options.feedFrame).

const sentences = text => String(text).match(/[^.!?]+[.!?]+/g).map(s => s.trim())
const TEXT_OF = { invite: INTRO_TEXTS.invite, again: INTRO_TEXTS.inviteAgain, later: INTRO_TEXTS.declined }
// «Игра» Пита по репликам: эмоция, поза (talk — говорит, lean — подаётся к камере) и лицо маскота (base / shy / love / bliss / pretend)
const ACT_OF = {
  invite: [{ emotion: 'surprised', pose: 'lean', face: 'bliss' }, { emotion: 'happy', pose: 'talk', face: 'base' }, { emotion: 'happy', pose: 'lean', face: 'base' }],
  again: [{ emotion: 'happy', pose: 'lean', face: 'love' }],
  later: [{ emotion: 'neutral', pose: 'talk', face: 'shy' }, { emotion: 'happy', pose: 'lean', face: 'base' }, { emotion: 'happy', pose: 'talk', face: 'love' }],
}

/** Реплики слайда по варианту: [{ id — ключ каталога голоса, text — что в облачке }] */
export function sceneLines(variant) {
  const ids = FEED_LINES_OF[variant] ?? FEED_LINES_OF.invite
  const parts = sentences(TEXT_OF[variant] ?? TEXT_OF.invite)
  return ids.map((id, i) => ({ id, text: parts[i] }))
}

// Тайминги слов каталога голоса ([{ w, t, e }], секунды) → формат сцены ([{ word, start, end }])
const timings = words => (Array.isArray(words) ? words.filter(x => Number.isFinite(x?.t) && Number.isFinite(x?.e) && x.e >= x.t).map(x => ({ word: String(x.w ?? ''), start: x.t, end: x.e })) : [])

function draft(variant, voice) {
  const acts = ACT_OF[variant] ?? ACT_OF.invite
  return {
    version: 2,
    id: `intro-pit-${variant}`,
    title: 'Пит приглашает в игру',
    location: 'cafe',
    characters: { a: { kind: 'cat', gender: 'male', name: 'Пит', skin: 'kit', pupilReaction: true, extraFace: true, voice: { pitch: 1, rate: 1 } } },
    slots: {}, // предметов нет: кадр — крупный план, фон рисует слайд (styles/intro-selfie.css)
    timeline: sceneLines(variant).map((l, i) => {
      const v = voice?.[l.id]
      const t = v?.url ? timings(v.words) : []
      return { who: 'a', text: l.text, ...acts[i % acts.length], ...(v?.url ? { audioUrl: v.url, ...(t.length ? { wordTimings: t } : {}) } : {}) }
    }),
    options: { bubbles: true, autoplay: true, loop: true, display: 'text', feedFrame: { scale: 1.6, x: 0, y: 0, anchor: 'bottom' } },
  }
}

/**
 * Сцена слайда Пита. variant — 'invite' | 'again' | 'later'; voice — озвученные реплики каталога { [id]: { url, words } } (introSceneVoice.js) или null.
 * Проверяется и нормализуется тем же путём, что сцены ленты (resolveSceneNode); запись озвучки не прошла проверку — сцена без звука.
 */
export function introScene(variant, voice = null) {
  const made = resolveSceneNode({ scene: draft(variant, voice) }, { minLines: 1 }).scene
  return made ?? resolveSceneNode({ scene: draft(variant, null) }, { minLines: 1 }).scene
}

/** В сцене есть хоть одна озвученная реплика (иначе чип «Включить звук» на слайде не нужен) */
export const sceneVoiced = scene => !!scene?.timeline?.some(l => l.audioUrl)
