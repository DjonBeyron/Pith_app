import { describe, it, expect } from 'vitest'
import { cipherAt, cipherQueue, cipherDur, CIPHER_STEP_MS, CIPHER_GAP_MS } from './dialogCipher.js'

describe('шифр подсказок', () => {
  const T = "I'd like a large one, please!"
  it('в начале всё зашифровано, но длина, пробелы и знаки на месте', () => {
    const s = cipherAt(T, 0, 3)
    expect([...s].length).toBe([...T].length)
    ;[...T].forEach((ch, i) => { if (!/[A-Za-z]/.test(ch)) expect([...s][i]).toBe(ch) })
    expect(s).not.toBe(T)
    expect(s[0]).toBe(s[0].toUpperCase()) // регистр сохраняется: «I» → заглавная
  })
  it('расшифровка идёт слева направо; в конце — настоящий текст', () => {
    const d = cipherDur(T.length)
    const mid = cipherAt(T, d / 2, 3)
    const k = Math.floor(T.length / 2)
    expect(mid.slice(0, k)).toBe(T.slice(0, k))
    expect(cipherAt(T, d, 3)).toBe(T)
    expect(cipherAt(T, d + 1000, 3)).toBe(T)
  })
  it('детерминирован при seed; знаки меняются не чаще раза в шаг', () => {
    expect(cipherAt(T, 100, 5)).toBe(cipherAt(T, 100, 5))
    expect(cipherAt(T, 0, 5)).toBe(cipherAt(T, 5, 5)) // тот же кадр шифра, открытых знаков ещё нет
    expect(cipherAt(T, 0, 5)).not.toBe(cipherAt(T, CIPHER_STEP_MS + 1, 5)) // следующий кадр — другие знаки
    expect(cipherAt(T, 60, 5)).not.toBe(cipherAt(T, 60, 6))
  })
  it('время: одна подсказка 750–880 мс, пауза 150 мс, три подсказки укладываются в ≈ 3 с, по очереди', () => {
    for (const n of [3, 12, 30, 80]) { expect(cipherDur(n)).toBeGreaterThanOrEqual(750); expect(cipherDur(n)).toBeLessThanOrEqual(880) }
    const q = cipherQueue([20, 25, 30])
    expect(q[1].start).toBe(q[0].start + q[0].dur + CIPHER_GAP_MS)
    expect(q[2].start).toBe(q[1].start + q[1].dur + CIPHER_GAP_MS)
    expect(q[2].start + q[2].dur).toBeLessThanOrEqual(3100)
  })
  it('длинный набор (пять пилюль дерева) сжимается и укладывается в ≈ 3 с', () => {
    const q = cipherQueue([14, 14, 16, 16, 8])
    expect(q.at(-1).start + q.at(-1).dur).toBeLessThanOrEqual(3150)
    expect(q.every(x => x.dur >= 420)).toBe(true)
  })
  it('цифры остаются цифрами, кириллица — буквами', () => {
    expect(cipherAt('24 часа', 0, 1)).toMatch(/^\d\d [а-яa-z]{4}$/i)
  })
})
