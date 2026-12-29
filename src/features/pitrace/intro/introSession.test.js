import { describe, it, expect, vi } from 'vitest'
import { readFileSync } from 'node:fs'
import { createIntroSession } from './introSession.js'

// Ход открытой игры-знакомства: сыграна до итога / брошена, кому что сообщается. Нет jsdom — логика слоя вынесена в чистый модуль, связка слоя проверяется сторожами по исходнику.
const ladder = ['how', 'nice', 'thank', 'where', 'good', 'later'].map((w, i) => ({ text: w, translation: `пер-${w}`, level: 'A1', step: 1 + (i > 3), moduleId: 'm1', lessonId: `l-${w}` }))
const res = { weak: ladder.map((w, i) => ({ text: w.text, acc: { pct: i ? 90 : 0, a: { first: [i ? { hit: 1, miss: 0, ms: 900 } : { hit: 0, miss: 1 }] }, b: { first: [{ hit: 1, miss: 0, ms: 900 }] } } })) }
const make = () => { const api = { introPlaying: vi.fn(), introAborted: vi.fn(), introPlayed: vi.fn() }, h = { onDone: vi.fn(), onSaid: vi.fn(), onClose: vi.fn() }; return { api, h, ses: createIntroSession({ api, ladder: () => ladder, handlers: () => h }) } }

describe('ход игры-знакомства', () => {
  it('«Начать» — шаг «играет»; итог — шаг «сыграно» с итогом; реплика доиграла — onSaid один раз; «Дальше» — onDone с тем же итогом', () => {
    const { api, h, ses } = make()
    ses.start(); expect(api.introPlaying).toHaveBeenCalledTimes(1)
    ses.said(); expect(h.onSaid).not.toHaveBeenCalled() // счёта ещё нет
    const outcome = ses.result({ res, tap: true, ru: true })
    expect(api.introPlayed).toHaveBeenCalledWith(outcome); expect(outcome.mode).toBe('tap')
    expect(outcome.mistakes.map(w => w.word)).toEqual(['how']); expect(outcome.mistakes[0]).toMatchObject({ moduleId: 'm1', lessonId: 'l-how', translation: 'пер-how' })
    ses.said(); ses.said(); expect(h.onSaid).toHaveBeenCalledTimes(1); expect(h.onSaid).toHaveBeenCalledWith(outcome)
    ses.gameDone(); expect(h.onDone).toHaveBeenCalledWith(outcome); expect(api.introAborted).not.toHaveBeenCalled(); expect(h.onClose).not.toHaveBeenCalled()
  })
  it('вышел посреди игры (счёта нет): игра брошена — следующая начнётся заново; onDone не зовётся', () => {
    const { api, h, ses } = make()
    ses.start(); ses.gameDone()
    expect(api.introAborted).toHaveBeenCalledTimes(1); expect(api.introPlayed).not.toHaveBeenCalled(); expect(h.onDone).not.toHaveBeenCalled()
    expect(h.onClose).toHaveBeenCalledWith({ started: true, aborted: true })
  })
  it('вторая игра после сыгранной / брошенной не берёт счёт первой; чужой счёт до «Начать» не принимается', () => {
    const { api, h, ses } = make()
    expect(ses.result({ res, tap: false, ru: true })).toBeNull(); expect(api.introPlayed).not.toHaveBeenCalled()
    ses.start(); ses.result({ res, tap: false, ru: true }); ses.start(); ses.gameDone()
    expect(h.onDone).not.toHaveBeenCalled(); expect(api.introAborted).toHaveBeenCalledTimes(1); expect(ses.outcome()).toBeNull()
  })
  it('крестик: закрытие без игры и после «Начать»', () => {
    const { h, ses } = make()
    ses.close(); expect(h.onClose).toHaveBeenLastCalledWith({ started: false, aborted: false })
    ses.start(); ses.close(); expect(h.onClose).toHaveBeenLastCalledWith({ started: true, aborted: false })
  })
  it('слой: модуль игры с планом знакомства, сигналы итога и реплики, крестик прячется под замком, причина — когда игра не собирается', () => {
    const src = readFileSync(new URL('./IntroOverlay.jsx', import.meta.url), 'utf8')
    expect(src).toContain("typeData: { rotate_phone: { plan } }"); expect(src).toContain('<RotatePhoneModule node={node} bare'); expect(src).toContain('onDone={ses.gameDone}')
    expect(src).toContain('onIntroResult(ses.result)'); expect(src).toContain('onIntroSaid(ses.said)')
    expect(src).toContain('(closable || (game && !plan))'); expect(src).toContain('data-testid="intro-why"'); expect(src).toContain('WHY_TEXT[game.why]')
    expect(src).not.toContain('requestAnimationFrame')
  })
})
