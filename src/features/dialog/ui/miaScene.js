// Сцена Мии за стойкой («Микафе»): одиночная сцена v2 — Мия (скин mia2) по центру, кафе, стойка с кофемашиной. Реплика одна на сцену: экран
// пересоздаёт сцену на каждую реплику Мии (key). Озвучка: audio реплики (ElevenLabs, ссылка из сборщика) → иначе голос системы / таймер (так работает режиссёр сцен).
// Облачко показывает только английский текст (display 'text'). Фартук бариста (apron: true) — опция скина mia2, только в этой сцене (mascotSprite.js).
import { normalizeSceneV2 } from '../../scene/v2/sceneSchemaV2.js'

const MIA = {
  kind: 'cat', gender: 'female', name: 'Мия', skin: 'mia2', apron: true, pupilReaction: true, extraFace: true, voice: { pitch: 1.3, rate: 0.9 },
}
const SLOTS = { window: null, 'wall-menu': null, ceiling: null, counter: null, 'floor-left': null, table: null } // предметов штатной сцены нет: стену кафе рисует DialogBackdrop

/** line — { text, ru?, audio?, words? } из режиссёра диалога (audio / words — озвучка Мии из dialog.voice, dialogVoice.withVoice) */
export function miaScene(line) {
  return normalizeSceneV2({
    version: 2, id: 'dlg-mia', title: 'Мия', location: 'cafe', characters: { a: MIA }, slots: SLOTS,
    timeline: [{
      who: 'a', text: line?.text ?? '', emotion: 'happy', face: 'base',
      ...(line?.ru ? { translation: line.ru } : {}), ...(line?.audio ? { audioUrl: line.audio } : {}), ...(line?.audio && (line?.words?.length || line?.mouth?.length) ? { wordTimings: line.words?.length ? line.words : line.mouth } : {}), // mouth — тайминги реплики со своим текстом диктора: рот идёт по звуку
    }],
    options: { bubbles: true, autoplay: false, loop: false, display: 'text' },
  })
}
