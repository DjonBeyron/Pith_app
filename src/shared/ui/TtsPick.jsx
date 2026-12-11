import { TTS_ENGINE_NAMES } from '../lib/localTtsApi.js'

// Три чипа «чем озвучивать»: ElevenLabs / Мой ПК · Квин / Мой ПК · MOSS. Общий для «Озвучка ПК» и блока озвучки финала. at — выбранный сейчас id, onPick(id) — выбор.
export default function TtsPick({ at, onPick }) {
  return Object.entries(TTS_ENGINE_NAMES).map(([id, name]) => (
    <button key={id} type="button" className={at === id ? 'aspChip aspChipOn' : 'aspChip'} onClick={() => onPick(id)} data-testid={id === 'qwen' ? 'ltt-pick-local' : `ltt-pick-${id}`}>{name}</button>
  ))
}
