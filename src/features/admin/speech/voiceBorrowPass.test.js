import { describe, it, expect, vi } from 'vitest'
import { voiceWithBorrow } from './voiceBorrowPass.js'
import { retryOnBorrow } from '../../../shared/lib/ttsBorrowAsk.js'
import { ttsErrorText } from '../../../shared/lib/ttsError.js'

const quotaBody = JSON.stringify({ detail: { status: 'quota_exceeded', message: 'This request exceeds your quota of 10000. You have 3 credits remaining, while 40 credits are required for this request.' } })
const PIT = ttsErrorText(401, quotaBody, 'pit'), MIA = ttsErrorText(401, quotaBody, 'mia')
const rows = [{ id: 'intro_invite' }, { id: 'intro_done' }, { id: 'mia_hello' }, { id: 'ok' }]

describe('вкладка «Голос»: заём кредитов при озвучке', () => {
  it('у Пита кончились кредиты: вопрос про аккаунт Мии, повтор только упавших строк, заём снят', async () => {
    const calls = [], borrowed = []
    const pass = vi.fn(async list => { calls.push(list.map(r => r.id)); return calls.length === 1 ? { intro_invite: PIT, intro_done: PIT, ok2: 'сеть' } : {} })
    const ask = vi.fn(() => true)
    const borrow = (f, retry, o) => retryOnBorrow(f, retry, { ...o, ask, quota: async () => ({ limit: 1000, used: 100 }), borrow: v => borrowed.push(v) })
    const failed = await voiceWithBorrow(rows, pass, borrow)
    expect(ask).toHaveBeenCalledTimes(1)
    expect(ask.mock.calls[0][0]).toMatch(/Пита закончились кредиты\. Занять у аккаунта Мии \(осталось 900\)/)
    expect(calls).toEqual([['intro_invite', 'intro_done', 'mia_hello', 'ok'], ['intro_invite', 'intro_done']])
    expect(borrowed).toEqual(['pit', ''])
    expect(failed).toEqual({ ok2: 'сеть' })
  })
  it('кредиты кончились у обоих: два отдельных вопроса, каждый про свой аккаунт', async () => {
    let n = 0
    const pass = async () => (n++ === 0 ? { intro_invite: PIT, mia_hello: MIA } : {})
    const owners = []
    const borrow = vi.fn(async (f, retry, { own }) => { owners.push([own, Object.keys(f)]); return retry(Object.keys(f)) })
    expect(await voiceWithBorrow(rows, pass, borrow)).toEqual({})
    expect(owners).toEqual([['pit', ['intro_invite']], ['mia', ['mia_hello']]])
  })
  it('кредиты ни при чём или общий сбой — вопроса нет, ошибки как были', async () => {
    const borrow = vi.fn()
    expect(await voiceWithBorrow(rows, async () => ({}), borrow)).toEqual({})
    expect(await voiceWithBorrow(rows, async () => ({ _all: PIT }), borrow)).toEqual({ _all: PIT })
    expect(borrow).not.toHaveBeenCalled()
    const real = (f, retry, o) => retryOnBorrow(f, retry, { ...o, ask: () => { throw new Error('вопроса быть не должно') } })
    expect(await voiceWithBorrow(rows, async () => ({ ok: 'сеть' }), real)).toEqual({ ok: 'сеть' })
  })
  it('отказ от займа — ошибка остаётся у строки', async () => {
    const borrow = (f, retry, o) => retryOnBorrow(f, retry, { ...o, ask: () => false, quota: async () => ({ limit: 10, used: 0 }), borrow: () => {} })
    expect(await voiceWithBorrow(rows, async () => ({ intro_invite: PIT }), borrow)).toEqual({ intro_invite: PIT })
  })
})
