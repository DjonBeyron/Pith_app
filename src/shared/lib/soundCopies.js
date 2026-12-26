// Копии звуков интерфейса в памяти для пути <audio>, когда запущенного AudioContext нет (чат финала после кафе: контекст в касании выхода создавать нельзя — sounds.js / chatAudioBack.js).
// typing-* записан очень тихо и слышен только с усилением, а <audio>.volume на iPhone не регулируется и выше 1 не бывает — поэтому усиление «запекается» в файл заранее: тот же буфер
// (normalizeBuffer), то же усиление и та же цепочка выхода с лимитером (audioLoudness.outputOf), что в пути Web Audio, но на OfflineAudioContext (жеста не требует, сессию не трогает) → WAV blob.
// Звуку без усиления (message-in) копия — сам файл в памяти: blob стартует сразу, а не по сети. Копии делаются только по просьбе (prepare); нет просьбы — sounds.js играет как раньше.
import { normalizeBuffer, outputOf } from './audioLoudness.js'
import { getSoundVolume, onSoundVolumeChange, needsGain } from './soundVolume.js'
import { encodeWav } from './wavEncode.js'
import { pLog } from './debug.js'

const RATE = 44100, TAIL_S = 0.1
const wanted = new Map()   // name → адрес файла
const copies = new Map()   // name → { key, url, gain }
const pending = new Map()  // name → ключ, который сейчас делается
const elements = new Map() // name → <audio> копии (создаются в касании — preloadSounds)

const env = () => ({
  Offline: globalThis.OfflineAudioContext ?? globalThis.webkitOfflineAudioContext,
  load: url => fetch(url, { cache: 'force-cache' }).then(r => { if (!r.ok) throw new Error(`HTTP ${r.status}`); return r.arrayBuffer() }),
  makeUrl: blob => URL.createObjectURL(blob),
})

async function render(name, url, gain, { Offline, load, makeUrl }) {
  const bytes = await load(url)
  if (gain === 1) return makeUrl(new Blob([bytes], { type: 'audio/mpeg' }))
  const src = await new Offline(1, 1, RATE).decodeAudioData(bytes)
  normalizeBuffer(src, name)
  const ctx = new Offline(1, Math.ceil((src.duration + TAIL_S) * RATE), RATE)
  const source = ctx.createBufferSource(), node = ctx.createGain()
  source.buffer = src
  node.gain.value = gain
  source.connect(node)
  node.connect(outputOf(ctx, { kind: 'копия звука интерфейса', log: () => {} }) ?? ctx.destination)
  source.start(0)
  const out = await ctx.startRendering()
  return makeUrl(new Blob([encodeWav(out.getChannelData(0), RATE)], { type: 'audio/wav' }))
}

function build(name, deps) {
  const url = wanted.get(name)
  const gain = needsGain(getSoundVolume(name)) ? getSoundVolume(name) : 1
  const key = `${url}|${gain}`
  if (copies.get(name)?.key === key || pending.get(name) === key) return Promise.resolve()
  pending.set(name, key)
  return render(name, url, gain, deps)
    .then(made => {
      if (pending.get(name) !== key) { URL.revokeObjectURL?.(made); return }
      pending.delete(name)
      const old = copies.get(name)
      copies.set(name, { key, url: made, gain })
      elements.delete(name)
      if (old) URL.revokeObjectURL?.(old.url)
    })
    .catch(e => { pending.delete(name); pLog(`[sound] копия ${name} не сделана: ${e?.message ?? e}`) })
}

/** Сделать копии: list — [[name, адрес файла]]. → Promise, всегда резолвится */
export function prepare(list, deps = env()) {
  for (const [name, url] of list) wanted.set(name, url)
  return Promise.all(list.map(([name]) => build(name, deps)))
}
onSoundVolumeChange(() => { if (wanted.size) { const deps = env(); for (const name of wanted.keys()) build(name, deps) } })

/** Создать элементы <audio> готовых копий — зовётся из preloadSounds, то есть в касании */
export function makeElements() {
  for (const [name, c] of copies) {
    if (elements.has(name)) continue
    const a = new Audio(c.url)
    a.preload = 'auto'
    a.load()
    elements.set(name, a)
  }
}
/** Элемент копии | null; gain — во сколько раз она усилена */
export const element = name => elements.get(name) ?? null
export const gainOf = name => copies.get(name)?.gain ?? 1
export const dropElements = () => elements.clear()
