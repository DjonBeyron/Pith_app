// Собрать zip-архив прямо в браузере, без сжатия (метод «store») и без библиотек: для небольших наборов текстовых файлов (установщик озвучки на ПК — admin/localtts/localTtsBundle.js).
const TABLE = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0 } return t })()
export function crc32(bytes) { let c = 0xffffffff; for (const b of bytes) c = TABLE[(c ^ b) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0 }

/** files: [{ name, text }] → Uint8Array архива (имена и содержимое — UTF-8) */
export function zipStore(files) {
  const enc = new TextEncoder()
  const parts = []; const central = []; let offset = 0
  const head = (sig, extra, name, crc, size) => { // общая часть заголовков: версия, флаг UTF-8 имён, метод 0, время/дата (01.01.2026), crc, размеры, длина имени
    const b = new DataView(new ArrayBuffer(extra.length * 2 + 26)); let p = 0
    for (const v of extra) b.setUint16((p += 2) - 2, v, true)
    for (const v of [20, 0x0800, 0, 0, 0x5c21]) b.setUint16((p += 2) - 2, v, true)
    for (const v of [crc, size, size]) b.setUint32((p += 4) - 4, v, true)
    b.setUint16(p, name.length, true); b.setUint16(p + 2, 0, true)
    return [Uint8Array.of(0x50, 0x4b, ...sig), new Uint8Array(b.buffer)]
  }
  for (const f of files) {
    const name = enc.encode(f.name); const data = enc.encode(f.text); const crc = crc32(data)
    const local = [...head([3, 4], [], name, crc, data.length), name, data]
    const tail = new DataView(new ArrayBuffer(14)); tail.setUint32(10, offset, true) // комментарий, диск, атрибуты — нули; смещение локального заголовка
    central.push(...head([1, 2], [20], name, crc, data.length), new Uint8Array(tail.buffer), name)
    parts.push(...local); offset += local.reduce((n, x) => n + x.length, 0)
  }
  const cdSize = central.reduce((n, x) => n + x.length, 0)
  const end = new DataView(new ArrayBuffer(22)); end.setUint32(0, 0x06054b50, true); end.setUint16(8, files.length, true); end.setUint16(10, files.length, true); end.setUint32(12, cdSize, true); end.setUint32(16, offset, true)
  const all = [...parts, ...central, new Uint8Array(end.buffer)]
  const out = new Uint8Array(all.reduce((n, x) => n + x.length, 0)); let at = 0
  for (const x of all) { out.set(x, at); at += x.length }
  return out
}
