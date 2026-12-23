// Видео-кружок Пита в чате (вступление перед кафе): одиночная сцена v2 — Пит (скин kit) говорит короткие русские реплики; нода `scene` режима `circle` проигрывает её как обычный кружок урока
// (кадр головы, кольцо, рот по озвучке). Озвучка реплик — из dialog.voice (по тексту), с таймингами слов для рта. lines — [{ text, audio?, words? }] (после withVoice).
import { PIT } from '../../scene/v2/scenePit.js'

/** Данные ноды `scene` для SceneModule: { scene (снимок v2), mode: 'circle', start: 'manual' } — как кружок обычного урока: сам не играет, ждёт тапа (владелец 2026-12-23: «в чате финала ничего автоматически») */
export function pitCircleData(lines) {
  return {
    mode: 'circle', start: 'manual',
    scene: {
      version: 2, id: 'dlg-pit-circle', title: 'Пит', location: 'office',
      characters: { a: { ...PIT, palette: { ...PIT.palette }, voice: { ...PIT.voice }, skin: 'kit', pupilReaction: true, extraFace: true } },
      slots: {},
      timeline: lines.map(l => ({
        who: 'a', text: String(l.text ?? '').slice(0, 140), emotion: 'happy',
        ...(l.audio ? { audioUrl: l.audio } : {}), ...(l.audio && (l.words?.length || l.mouth?.length) ? { wordTimings: l.words?.length ? l.words : l.mouth } : {}), // mouth — тайминги реплик с «как сказать» (как в miaScene.js): по ним округлый рот
      })),
      options: { bubbles: false, autoplay: false, loop: false, display: 'none' },
    },
  }
}
