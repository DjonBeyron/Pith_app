// Кодировщик WAV (моно, 16 бит): склейка реплик кружка (features/dialog/ui/circleJoin.js) и усиленные копии звуков интерфейса (soundCopies.js).

/** Писатель по кускам: { buf, fill(from, to) } — длинный звук кодируется с передышками, не занимая главный поток */
export function wavWriter(pcm, rate) {
  const buf = new ArrayBuffer(44 + pcm.length * 2), v = new DataView(buf)
  const str = (o, s) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)) }
  str(0, 'RIFF'); v.setUint32(4, 36 + pcm.length * 2, true); str(8, 'WAVEfmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true)
  v.setUint32(24, rate, true); v.setUint32(28, rate * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); str(36, 'data'); v.setUint32(40, pcm.length * 2, true)
  const out = new Int16Array(buf, 44)
  return { buf, fill(from, to) { for (let i = from; i < to; i++) { const s = pcm[i]; out[i] = s >= 1 ? 32767 : s <= -1 ? -32768 : Math.round(s * 32767) } } }
}

/** Моно-сэмплы −1…1 → WAV 16 бит (ArrayBuffer) */
export function encodeWav(pcm, rate) {
  const { buf, fill } = wavWriter(pcm, rate)
  fill(0, pcm.length)
  return buf
}
