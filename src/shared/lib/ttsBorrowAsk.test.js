import { describe, it, expect, vi } from 'vitest'
import { retryOnBorrow, outOfCredits } from './ttsBorrowAsk.js'
import { ttsErrorText } from './ttsError.js'

const OUT = 'ElevenLabs: закончились кредиты аккаунта Пита'
const opts = over => ({ ask: vi.fn(() => true), quota: vi.fn(async () => ({ limit: 1000, used: 400 })), borrow: vi.fn(), ...over })

describe('«Занять кредиты» при озвучке слов (лесенка, посты)', () => {
  it('настоящий текст ошибки ElevenLabs про квоту распознаётся как «кончились кредиты»', () => {
    const text = ttsErrorText(401, JSON.stringify({ detail: { status: 'quota_exceeded', message: 'This request exceeds your quota of 10000. You have 3 credits remaining, while 40 credits are required for this request.' } }))
    expect(outOfCredits({ a: text })).toEqual(['a'])
  })
  it('кредиты ни при чём — вопроса нет, ошибки как были', async () => {
    const o = opts(), failed = { a: 'сеть' }
    expect(await retryOnBorrow(failed, vi.fn(), o)).toBe(failed)
    expect(o.ask).not.toHaveBeenCalled()
  })
  it('согласие: заём у Мии включается только на повтор, повторяется только упавшее из-за кредитов, потом заём снят', async () => {
    const o = opts(), calls = []
    const retry = vi.fn(async ids => { calls.push(o.borrow.mock.calls.at(-1)?.[0]); return ids.includes('b') ? { b: 'всё ещё нет' } : {} })
    const out = await retryOnBorrow({ a: OUT, b: OUT, c: 'сеть' }, retry, o)
    expect(o.quota).toHaveBeenCalledWith('mia')
    expect(o.ask.mock.calls[0][0]).toMatch(/Занять у аккаунта Мии \(осталось 600\)\? Озвучится голосом Пита/)
    expect(retry).toHaveBeenCalledWith(['a', 'b'])
    expect(calls).toEqual(['pit']) // во время повтора заём включён
    expect(o.borrow.mock.calls.map(c => c[0])).toEqual(['pit', ''])
    expect(out).toEqual({ c: 'сеть', b: 'всё ещё нет' })
  })
  it('отказ или пустой аккаунт Мии — не занимаем; сбой повтора всё равно снимает заём', async () => {
    const no = opts({ ask: vi.fn(() => false) }), failed = { a: OUT }
    expect(await retryOnBorrow(failed, vi.fn(), no)).toBe(failed)
    expect(no.borrow).not.toHaveBeenCalled()
    const empty = opts({ quota: vi.fn(async () => ({ limit: 100, used: 100 })) })
    expect(await retryOnBorrow(failed, vi.fn(), empty)).toBe(failed)
    expect(empty.ask).not.toHaveBeenCalled()
    const boom = opts()
    await expect(retryOnBorrow(failed, async () => { throw new Error('x') }, boom)).rejects.toThrow('x')
    expect(boom.borrow.mock.calls.at(-1)[0]).toBe('')
  })
})
